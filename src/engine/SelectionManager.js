/**
 * SelectionManager.js — Mesh Classification, BVH Raycasting & Jewelry-Aware Picking (Aurum Studio 3D)
 *
 * Uses exported `PickingPlugin` + `ObjectPicker` + `OutlinePlugin` with:
 * - Lazy iterative AABB BVH acceleration for high-poly meshes (100k-600k+ tris -> <0.5ms raycast)
 * - Touch/pointer coordinate & click timing fixes on `ObjectPicker`
 * - Non-ground exclusion + prong-glaze micro-tolerance + ±4px click halo for tiny pavé/marquise gems
 */
import {
    BackSide,
    Box3,
    Color,
    DoubleSide,
    Matrix4,
    ObjectPicker,
    Ray,
    Raycaster,
    Triangle,
    Vector2,
    Vector3,
} from '@aurum/render-core'

const _invMat = new Matrix4()
const _localRay = new Ray()
const _localHit = new Vector3()
const _worldHit = new Vector3()
const _vA = new Vector3()
const _vB = new Vector3()
const _vC = new Vector3()
const _faceNormal = new Vector3()
const _probeMouse = new Vector2()

const BVH_MIN_TRIS = 4000
const BVH_MAX_LEAF_TRIS = 16
const PRONG_GRAZE_WORLD_DIST = 0.085
const TINY_GEM_PROBE_PX = 5.5
const PRONG_BEZEL_HALO_PX = 4.0

function isGroundObject(obj) {
    let cur = obj
    while (cur) {
        if (cur.userData?.isGroundMesh || cur.name === 'Ground Plane') return true
        cur = cur.parent
    }
    return false
}

/**
 * Exclude ground planes from raycasting so 72x72 showcase floors never slow down or block picking.
 */
export function disableGroundRaycast(viewer) {
    const ground = viewer?.getPluginByType?.('Ground')
    const gm = ground?.mesh?.modelObject || ground?.mesh
    if (gm) {
        gm.userData.isGroundMesh = true
        gm.userData.userSelectable = false
        gm.userData.allowPicking = false
        gm.raycast = () => {}
    }
    viewer?.scene?.modelRoot?.traverse?.((obj) => {
        if (obj.userData?.isGroundMesh || obj.name === 'Ground Plane') {
            obj.userData.userSelectable = false
            obj.userData.allowPicking = false
            obj.raycast = () => {}
        }
    })
}

/**
 * Build a compact flat iterative AABB BVH for any BufferGeometry >= BVH_MIN_TRIS triangles.
 */
function ensureGeometryBVH(geometry) {
    if (!geometry?.isBufferGeometry) return null
    if (geometry.__aurumBVH) return geometry.__aurumBVH

    const pos = geometry.attributes?.position
    if (!pos) return null
    const index = geometry.index
    const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3)
    if (triCount < BVH_MIN_TRIS) return null

    const triBounds = new Float32Array(triCount * 6)
    const triCenters = new Float32Array(triCount * 3)
    const triOrder = new Int32Array(triCount)

    for (let t = 0; t < triCount; t++) {
        triOrder[t] = t
        const i0 = index ? index.getX(t * 3) : t * 3
        const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1
        const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2

        const x0 = pos.getX(i0), y0 = pos.getY(i0), z0 = pos.getZ(i0)
        const x1 = pos.getX(i1), y1 = pos.getY(i1), z1 = pos.getZ(i1)
        const x2 = pos.getX(i2), y2 = pos.getY(i2), z2 = pos.getZ(i2)

        const b = t * 6
        triBounds[b] = x0 < x1 ? (x0 < x2 ? x0 : x2) : (x1 < x2 ? x1 : x2)
        triBounds[b + 1] = y0 < y1 ? (y0 < y2 ? y0 : y2) : (y1 < y2 ? y1 : y2)
        triBounds[b + 2] = z0 < z1 ? (z0 < z2 ? z0 : z2) : (z1 < z2 ? z1 : z2)
        triBounds[b + 3] = x0 > x1 ? (x0 > x2 ? x0 : x2) : (x1 > x2 ? x1 : x2)
        triBounds[b + 4] = y0 > y1 ? (y0 > y2 ? y0 : y2) : (y1 > y2 ? y1 : y2)
        triBounds[b + 5] = z0 > z1 ? (z0 > z2 ? z0 : z2) : (z1 > z2 ? z1 : z2)

        const c = t * 3
        triCenters[c] = (x0 + x1 + x2) * (1 / 3)
        triCenters[c + 1] = (y0 + y1 + y2) * (1 / 3)
        triCenters[c + 2] = (z0 + z1 + z2) * (1 / 3)
    }

    // Iterative top-down median split over centroid extent
    const maxNodes = Math.max(8, triCount * 2)
    const nodeBounds = new Float32Array(maxNodes * 6)
    const nodeLeft = new Int32Array(maxNodes) // internal: left child idx, leaf: start offset in triOrder
    const nodeRight = new Int32Array(maxNodes) // internal: right child idx (>0), leaf: -triCount (<0)
    let nodeCount = 1

    const stack = [{ nodeIdx: 0, start: 0, count: triCount }]
    while (stack.length > 0) {
        const { nodeIdx, start, count } = stack.pop()

        let minX = Infinity, minY = Infinity, minZ = Infinity
        let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity
        let cMinX = Infinity, cMinY = Infinity, cMinZ = Infinity
        let cMaxX = -Infinity, cMaxY = -Infinity, cMaxZ = -Infinity

        const end = start + count
        for (let k = start; k < end; k++) {
            const t = triOrder[k]
            const b = t * 6
            if (triBounds[b] < minX) minX = triBounds[b]
            if (triBounds[b + 1] < minY) minY = triBounds[b + 1]
            if (triBounds[b + 2] < minZ) minZ = triBounds[b + 2]
            if (triBounds[b + 3] > maxX) maxX = triBounds[b + 3]
            if (triBounds[b + 4] > maxY) maxY = triBounds[b + 4]
            if (triBounds[b + 5] > maxZ) maxZ = triBounds[b + 5]

            const c = t * 3
            const cx = triCenters[c], cy = triCenters[c + 1], cz = triCenters[c + 2]
            if (cx < cMinX) cMinX = cx
            if (cy < cMinY) cMinY = cy
            if (cz < cMinZ) cMinZ = cz
            if (cx > cMaxX) cMaxX = cx
            if (cy > cMaxY) cMaxY = cy
            if (cz > cMaxZ) cMaxZ = cz
        }

        const nb = nodeIdx * 6
        nodeBounds[nb] = minX
        nodeBounds[nb + 1] = minY
        nodeBounds[nb + 2] = minZ
        nodeBounds[nb + 3] = maxX
        nodeBounds[nb + 4] = maxY
        nodeBounds[nb + 5] = maxZ

        if (count <= BVH_MAX_LEAF_TRIS || nodeCount + 2 >= maxNodes) {
            nodeLeft[nodeIdx] = start
            nodeRight[nodeIdx] = -count
            continue
        }

        const ex = cMaxX - cMinX
        const ey = cMaxY - cMinY
        const ez = cMaxZ - cMinZ
        const axis = ex >= ey && ex >= ez ? 0 : (ey >= ez ? 1 : 2)
        const mid = (axis === 0 ? cMinX + cMaxX : axis === 1 ? cMinY + cMaxY : cMinZ + cMaxZ) * 0.5

        if ((axis === 0 ? ex : axis === 1 ? ey : ez) < 1e-6) {
            nodeLeft[nodeIdx] = start
            nodeRight[nodeIdx] = -count
            continue
        }

        let i = start
        let j = end - 1
        while (i <= j) {
            const cVal = triCenters[triOrder[i] * 3 + axis]
            if (cVal < mid) {
                i++
            } else {
                const tmp = triOrder[i]
                triOrder[i] = triOrder[j]
                triOrder[j] = tmp
                j--
            }
        }

        const leftCount = i - start
        if (leftCount === 0 || leftCount === count) {
            const half = count >> 1
            nodeLeft[nodeIdx] = nodeCount++
            nodeRight[nodeIdx] = nodeCount++
            stack.push({ nodeIdx: nodeRight[nodeIdx], start: start + half, count: count - half })
            stack.push({ nodeIdx: nodeLeft[nodeIdx], start, count: half })
        } else {
            nodeLeft[nodeIdx] = nodeCount++
            nodeRight[nodeIdx] = nodeCount++
            stack.push({ nodeIdx: nodeRight[nodeIdx], start: i, count: count - leftCount })
            stack.push({ nodeIdx: nodeLeft[nodeIdx], start, count: leftCount })
        }
    }

    const bvh = {
        triCount,
        triOrder,
        nodeBounds: nodeBounds.subarray(0, nodeCount * 6),
        nodeLeft: nodeLeft.subarray(0, nodeCount),
        nodeRight: nodeRight.subarray(0, nodeCount),
    }
    geometry.__aurumBVH = bvh
    return bvh
}

function rayIntersectsNodeAABB(ray, bounds, offset) {
    const ox = ray.origin.x, oy = ray.origin.y, oz = ray.origin.z
    const dx = ray.direction.x, dy = ray.direction.y, dz = ray.direction.z
    const eps = 1e-5

    let tmin = -Infinity
    let tmax = Infinity

    if (Math.abs(dx) < 1e-12) {
        if (ox < bounds[offset] - eps || ox > bounds[offset + 3] + eps) return false
    } else {
        const invX = 1 / dx
        const t1 = (bounds[offset] - eps - ox) * invX
        const t2 = (bounds[offset + 3] + eps - ox) * invX
        tmin = t1 < t2 ? t1 : t2
        tmax = t1 > t2 ? t1 : t2
    }

    if (Math.abs(dy) < 1e-12) {
        if (oy < bounds[offset + 1] - eps || oy > bounds[offset + 4] + eps) return false
    } else {
        const invY = 1 / dy
        const t1 = (bounds[offset + 1] - eps - oy) * invY
        const t2 = (bounds[offset + 4] + eps - oy) * invY
        const tymin = t1 < t2 ? t1 : t2
        const tymax = t1 > t2 ? t1 : t2
        if (tmin > tymax || tymin > tmax) return false
        if (tymin > tmin) tmin = tymin
        if (tymax < tmax) tmax = tymax
    }

    if (Math.abs(dz) < 1e-12) {
        if (oz < bounds[offset + 2] - eps || oz > bounds[offset + 5] + eps) return false
    } else {
        const invZ = 1 / dz
        const t1 = (bounds[offset + 2] - eps - oz) * invZ
        const t2 = (bounds[offset + 5] + eps - oz) * invZ
        const tzmin = t1 < t2 ? t1 : t2
        const tzmax = t1 > t2 ? t1 : t2
        if (tmin > tzmax || tzmin > tmax) return false
        if (tzmax < tmax) tmax = tzmax
    }

    return tmax >= 0
}

function attachBVHRaycast(mesh) {
    if (!mesh?.isMesh || !mesh.geometry?.isBufferGeometry || mesh.__aurumBvhPatched) return
    if (mesh.isInstancedMesh || mesh.isSkinnedMesh || mesh.geometry.morphAttributes?.position?.length) return
    const pos = mesh.geometry.attributes?.position
    if (!pos) return
    const index = mesh.geometry.index
    const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3)
    if (triCount < BVH_MIN_TRIS) return

    const origRaycast = mesh.raycast
    mesh.__aurumBvhPatched = true
    mesh.raycast = function (raycaster, intersects) {
        const geo = this.geometry
        const mat = this.material
        if (!mat || !geo || geo.drawRange?.start > 0 || (geo.groups?.length || 0) > 1) {
            return origRaycast.call(this, raycaster, intersects)
        }
        try {
            if (!geo.boundingSphere) geo.computeBoundingSphere()
            const sphere = geo.boundingSphere
            if (sphere) {
                _localHit.copy(sphere.center).applyMatrix4(this.matrixWorld)
                const scaleSq = this.matrixWorld.getMaxScaleOnAxis?.() || 1
                const worldRad = sphere.radius * scaleSq
                if (raycaster.ray.distanceSqToPoint(_localHit) > worldRad * worldRad) return
            }

            const bvh = geo.__aurumBVH || ensureGeometryBVH(geo)
            if (!bvh) return origRaycast.call(this, raycaster, intersects)

            _invMat.copy(this.matrixWorld).invert()
            _localRay.copy(raycaster.ray).applyMatrix4(_invMat)

            const posAttr = geo.attributes.position
            const idxAttr = geo.index
            const side = Array.isArray(mat) ? (mat[0]?.side ?? DoubleSide) : (mat.side ?? DoubleSide)
            const backfaceCull = side !== DoubleSide
            const flipWinding = side === BackSide

            const stack = [0]
            while (stack.length > 0) {
                const nodeIdx = stack.pop()
                if (!rayIntersectsNodeAABB(_localRay, bvh.nodeBounds, nodeIdx * 6)) continue

                const rightOrNegCount = bvh.nodeRight[nodeIdx]
                if (rightOrNegCount < 0) {
                    const start = bvh.nodeLeft[nodeIdx]
                    const count = -rightOrNegCount
                    for (let k = start; k < start + count; k++) {
                        const t = bvh.triOrder[k]
                        const a = idxAttr ? idxAttr.getX(t * 3) : t * 3
                        const b = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1
                        const c = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2
                        _vA.fromBufferAttribute(posAttr, a)
                        _vB.fromBufferAttribute(posAttr, b)
                        _vC.fromBufferAttribute(posAttr, c)

                        const hit = flipWinding
                            ? _localRay.intersectTriangle(_vA, _vC, _vB, true, _localHit)
                            : _localRay.intersectTriangle(_vA, _vB, _vC, backfaceCull, _localHit)
                        if (!hit) continue

                        _worldHit.copy(_localHit).applyMatrix4(this.matrixWorld)
                        const dist = raycaster.ray.origin.distanceTo(_worldHit)
                        if (dist < raycaster.near || dist > raycaster.far) continue

                        Triangle.getNormal(_vA, _vB, _vC, _faceNormal)
                        intersects.push({
                            distance: dist,
                            point: _worldHit.clone(),
                            face: { a, b, c, normal: _faceNormal.clone(), materialIndex: 0 },
                            faceIndex: t,
                            object: this,
                        })
                    }
                } else {
                    stack.push(rightOrNegCount)
                    stack.push(bvh.nodeLeft[nodeIdx])
                }
            }
        } catch {
            return origRaycast.call(this, raycaster, intersects)
        }
    }
}

export class SelectionManager {
    constructor() {
        this.raycaster = new Raycaster()
        this.pointer = new Vector2()
        this.selectedMesh = null
        this._pickingPlugin = null
        this._outlinePlugin = null
        this._meshCategories = new Map() // mesh.uuid -> 'gem' | 'metal'
        this._onSelectionChange = null
        this._suppressPickEvent = false
        this._lastAltKey = false
        this._isResolvingClick = false
        this._bvhIdleHandle = null
    }

    /**
     * Heuristic mesh classification: `DiamondMaterial` or diamond-named meshes -> `'gem'`.
     */
    classifyMesh(mesh) {
        if (!mesh || !mesh.isMesh) return 'metal'
        if (this._meshCategories.has(mesh.uuid)) {
            return this._meshCategories.get(mesh.uuid)
        }

        const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
        if (mat?.isDiamondMaterial || mat?.typeSlug === 'dmat') return 'gem'

        const name = (mesh.name || '').toLowerCase()
        const matName = (mat?.name || '').toLowerCase()
        const gemKeywords = ['gem', 'diamond', 'stone', 'brilliant', 'round', 'oval', 'emerald', 'pear', 'marquise', 'baguette', 'cushion', 'radiant', 'asscher', 'heart', 'princess', 'trilliant', 'ruby', 'sapphire', 'amethyst', 'citrine', 'topaz', 'garnet', 'morganite', 'pave', 'melee', 'solitaire', 'center_stone', 'side_stone', 'halo']
        const metalKeywords = ['gold', 'silver', 'platinum', 'metal', 'band', 'shank', 'prong', 'bezel', 'setting', 'gallery', 'bridge', 'basket', 'cathedral', 'collar', 'head', 'ring', 'rose', 'yellow', 'white', 'rhodium', 'palladium', 'titanium']

        const combined = `${name} ${matName}`
        for (const kw of gemKeywords) {
            if (combined.includes(kw)) return 'gem'
        }
        for (const kw of metalKeywords) {
            if (combined.includes(kw)) return 'metal'
        }
        if (mat?.metalness > 0.4) return 'metal'
        return 'metal'
    }

    setMeshCategory(meshUuid, category) {
        this._meshCategories.set(meshUuid, category)
    }

    getMeshCategory(mesh) {
        if (!mesh) return 'metal'
        return this._meshCategories.get(mesh.uuid) || this.classifyMesh(mesh)
    }

    /**
     * Keep `PickingPlugin` & `DepthOfFieldPlugin` synchronized so switching models/stages never drops picking.
     */
    syncOptions(viewer, pickingOpts = {}) {
        const pick = this._pickingPlugin || viewer?.getPluginByType?.('Picking') || null
        if (pick) {
            this._pickingPlugin = pick
            const wantEnabled = pickingOpts.enabled !== false
            if (pick.enabled !== wantEnabled) pick.enabled = wantEnabled
            if (pickingOpts.autoFocus !== undefined) pick.autoFocus = Boolean(pickingOpts.autoFocus)
            if (pickingOpts.multiSelectEnabled !== undefined) {
                pick.multiSelectEnabled = Boolean(pickingOpts.multiSelectEnabled)
            }
        }
        const dof = viewer?.getPluginByType?.('DepthOfField')
        if (dof && 'enableEdit' in dof && dof.enableEdit) {
            // Prevent DoF click-to-focus from clearing PickingPlugin selection
            dof.enableEdit = false
        }
        disableGroundRaycast(viewer)
    }

    /**
     * Mark loaded model meshes pickable, silence ground raycasts, and lazily build BVHs for heavy meshes.
     */
    prepareSceneForPicking(viewer, pickingOpts = {}) {
        if (!viewer?.scene) return
        this.syncOptions(viewer, pickingOpts)

        const root = viewer.scene.modelRoot?.modelObject || viewer.scene.modelRoot
        const heavyMeshes = []
        root?.traverse?.((obj) => {
            if (obj.userData?.isGroundMesh || obj.name === 'Ground Plane') {
                obj.userData.userSelectable = false
                obj.userData.allowPicking = false
                obj.raycast = () => {}
                return
            }
            if (obj.userData) {
                if (obj.userData.userSelectable === false) obj.userData.userSelectable = true
                if (obj.userData.bboxVisible === false) obj.userData.bboxVisible = true
            }
            if (obj.isMesh) {
                if (!obj.assetType && !obj.userData?.iModel?.assetType) {
                    obj.userData.allowPicking = true
                }
                attachBVHRaycast(obj)
                const pos = obj.geometry?.attributes?.position
                const tris = obj.geometry?.index
                    ? Math.floor(obj.geometry.index.count / 3)
                    : Math.floor((pos?.count || 0) / 3)
                if (tris >= BVH_MIN_TRIS && !obj.geometry?.__aurumBVH) {
                    heavyMeshes.push(obj.geometry)
                }
            }
        })

        if (heavyMeshes.length > 0) {
            if (this._bvhIdleHandle) {
                clearTimeout(this._bvhIdleHandle)
                this._bvhIdleHandle = null
            }
            this._bvhIdleHandle = setTimeout(() => {
                this._bvhIdleHandle = null
                for (const geo of heavyMeshes) {
                    ensureGeometryBVH(geo)
                }
            }, 60)
        }
    }

    /**
     * Patch `ObjectPicker` so pointer taps (desktop & mobile), prong grazing, and BVH raycasts work across all models & stages.
     */
    _installRobustObjectPicker(viewer, pickPlugin) {
        const picker = pickPlugin?.picker
        if (!picker || picker.__aurumPatched) return
        picker.__aurumPatched = true

        ObjectPicker.PointerClickMaxTime = 480
        ObjectPicker.PointerClickMaxDistance = 0.08

        const self = this
        const origDown = picker.onPointerDown?.bind(picker)
        if (origDown) {
            picker.onPointerDown = function (e) {
                if (e && e.isPrimary !== false) {
                    self._lastAltKey = Boolean(e.altKey)
                    picker.updateMouseFromEvent?.(e)
                }
                return origDown(e)
            }
        }

        const origUp = picker.onPointerUp?.bind(picker)
        if (origUp) {
            picker.onPointerUp = function (e) {
                if (e && e.isPrimary !== false) {
                    self._lastAltKey = Boolean(e.altKey)
                    picker.updateMouseFromEvent?.(e)
                }
                return origUp(e)
            }
        }

        const origClick = picker.onPointerClick?.bind(picker)
        if (origClick) {
            picker.onPointerClick = function (e) {
                if (viewer.__aurumGizmoDragging) return
                if (performance.now() - (viewer.__aurumGizmoDragEndTime || 0) < 120) return
                self._isResolvingClick = true
                try {
                    return origClick(e)
                } finally {
                    self._isResolvingClick = false
                }
            }
        }

        const origCondition = picker.selectionCondition
        picker.selectionCondition = (o) => {
            if (!o || isGroundObject(o)) return false
            if (origCondition && origCondition(o)) return true
            if (!o.visible || !o.material || o.material.type === 'ShadowMaterial') return false
            let cur = o
            while (cur) {
                if (!cur.visible) return false
                if (isGroundObject(cur)) return false
                if (cur.userData?.userSelectable === false) return false
                cur = cur.parent
            }
            return Boolean(o.isMesh && !o.userData?.isWidget)
        }

        const resolveFilteredHits = (ndcX, ndcY, camObj, modelRoot) => {
            picker.raycaster.setFromCamera({ x: ndcX, y: ndcY }, camObj)
            const rawHits = picker.raycaster.intersectObjects([modelRoot], true)
            const seen = new Set()
            const filtered = []
            for (const hit of rawHits) {
                const obj = hit.object
                if (!obj || !obj.isMesh || seen.has(obj.id)) continue
                seen.add(obj.id)
                let cur = obj
                while (cur && !(cur.visible && picker.selectionCondition(cur))) {
                    cur = cur.parent
                }
                if (cur) filtered.push(hit)
            }
            return filtered
        }

        const pickPreferredHit = (hits, preferGemGraze = true) => {
            if (!hits || hits.length === 0) return null
            if (self._lastAltKey && picker.selectedObject) {
                const curIdx = hits.findIndex((h) => h.object.id === picker.selectedObject.id)
                if (curIdx >= 0 && curIdx + 1 < hits.length) {
                    return hits[curIdx + 1]
                }
            }
            const top = hits[0]
            if (preferGemGraze && self.getMeshCategory(top.object) !== 'gem') {
                const gemNear = hits.find(
                    (h) => self.getMeshCategory(h.object) === 'gem' && (h.distance - top.distance) <= PRONG_GRAZE_WORLD_DIST
                )
                if (gemNear) return gemNear
            }
            return top
        }

        picker.checkIntersection = function () {
            const camObj = picker._camera?.cameraObject
            const modelRoot = picker._scene?.modelRoot?.modelObject || picker._scene?.modelRoot
            if (!camObj || !modelRoot) return null

            camObj.updateMatrixWorld?.()
            disableGroundRaycast(viewer)

            let filtered = resolveFilteredHits(picker.mouse.x, picker.mouse.y, camObj, modelRoot)
            let chosen = pickPreferredHit(filtered, true)

            // Micro halo probe on clicks that miss tiny pavé edges or graze thin metal bezel/gallery lips within PRONG_BEZEL_HALO_PX of an exposed gem
            if (self._isResolvingClick && picker.domElement && !self._lastAltKey) {
                const chosenIsGem = chosen && self.getMeshCategory(chosen.object) === 'gem'
                if (!chosen || !chosenIsGem) {
                    const rect = picker.domElement.getBoundingClientRect()
                    if (rect.width > 1 && rect.height > 1) {
                        const radiusPx = chosen ? PRONG_BEZEL_HALO_PX : TINY_GEM_PROBE_PX
                        const dx = (radiusPx * 2) / rect.width
                        const dy = (radiusPx * 2) / rect.height
                        const offsets = [
                            [dx, 0], [-dx, 0], [0, dy], [0, -dy],
                            [dx * 0.72, dy * 0.72], [-dx * 0.72, dy * 0.72], [dx * 0.72, -dy * 0.72], [-dx * 0.72, -dy * 0.72],
                        ]
                        let bestGem = null
                        let bestMetal = null
                        for (const [ox, oy] of offsets) {
                            const px = picker.mouse.x + ox
                            const py = picker.mouse.y + oy
                            if (px < -1 || px > 1 || py < -1 || py > 1) continue
                            const probeHits = resolveFilteredHits(px, py, camObj, modelRoot)
                            if (probeHits.length === 0) continue
                            const topProbe = probeHits[0]
                            if (chosen) {
                                // Only rescue metal rim/prong click if probe hits an unobstructed exposed gem at matching depth
                                if (
                                    self.getMeshCategory(topProbe.object) === 'gem' &&
                                    Math.abs(topProbe.distance - chosen.distance) <= 0.14 &&
                                    (!bestGem || topProbe.distance < bestGem.distance)
                                ) {
                                    bestGem = topProbe
                                    filtered = probeHits
                                }
                            } else {
                                const gemHit = probeHits.find((h) => self.getMeshCategory(h.object) === 'gem')
                                if (gemHit && (!bestGem || gemHit.distance < bestGem.distance)) {
                                    bestGem = gemHit
                                    filtered = probeHits
                                } else if (!bestMetal || topProbe.distance < bestMetal.distance) {
                                    bestMetal = topProbe
                                    if (!bestGem) filtered = probeHits
                                }
                            }
                        }
                        if (bestGem) {
                            chosen = bestGem
                        } else if (!chosen && bestMetal) {
                            chosen = bestMetal
                        }
                    }
                }
            }

            if (!chosen) return null
            picker._firstHit = chosen.object
            return {
                selectedObject: chosen.object,
                intersect: chosen,
                intersects: filtered,
                mouse: picker.mouse.toArray(),
            }
        }
    }

    /**
     * Configure `OutlinePlugin` & `PickingPlugin` defaults.
     */
    attachPlugins(viewer, onSelectionChange, initialPickingOpts = {}) {
        this._onSelectionChange = onSelectionChange
        if (!viewer) return

        this._pickingPlugin = viewer.getPluginByType?.('Picking') || null
        this._outlinePlugin = viewer.getPluginByType?.('Outline') || null

        if (this._outlinePlugin?.config) {
            const cfg = this._outlinePlugin.config
            cfg.enabled = true
            // Crisp edge outline without opaque face tint overwrite (`transparency = 0.84`)
            cfg.enableHighlight = false
            cfg.enableDynamicSelection = true
            cfg.outlineIntensity = 1.6
            cfg.transparency = 0.84
            cfg.highlightTransparency = 0.84
            cfg.highlightMaterialSameNames = false
            cfg._outlineThickness = 1.8
            cfg.outlineColor?.set?.('#b48a3e')
            cfg.setDirty?.()
        }

        if (this._pickingPlugin) {
            this._pickingPlugin.enabled = initialPickingOpts.enabled !== false
            this._pickingPlugin.multiSelectEnabled = initialPickingOpts.multiSelectEnabled !== false
            this._pickingPlugin.autoFocus = Boolean(initialPickingOpts.autoFocus)
            this._installRobustObjectPicker(viewer, this._pickingPlugin)
            this._pickingHandler = () => {
                if (this._suppressPickEvent) return
                const picked = this._pickingPlugin.getSelectedObject?.() || null
                const mesh = picked?.isMesh ? picked : null
                if (mesh !== this.selectedMesh) {
                    this.selectedMesh = mesh
                    this._onSelectionChange?.(mesh)
                }
            }
            this._pickingPlugin.addEventListener?.('selectedObjectChanged', this._pickingHandler)
        }
    }

    /**
     * Discover and index selectable meshes under `scene.modelRoot`, excluding ground planes.
     */
    discoverSceneMeshes(scene) {
        const gems = []
        const metals = []
        const root = scene?.modelRoot || scene
        if (!root) return { gems, metals }

        root.traverse((obj) => {
            if (!obj.isMesh || !obj.visible) return
            if (isGroundObject(obj)) return

            const cat = this.getMeshCategory(obj)
            const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material
            const colorHex = mat?.color?.getHexString ? `#${mat.color.getHexString()}` : '#e5e7eb'

            const entry = {
                uuid: obj.uuid,
                name: obj.name || (cat === 'gem' ? `Gem ${gems.length + 1}` : `Metal ${metals.length + 1}`),
                matUuid: mat?.uuid || '',
                matName: mat?.name || '',
                groupKey: (obj.name || '').replace(/[_\s.-]*\d+$/, '') || mat?.name || obj.uuid,
                colorHex,
                isDiamondMaterial: Boolean(mat?.isDiamondMaterial),
                mesh: obj,
            }

            if (cat === 'gem') gems.push(entry)
            else metals.push(entry)
        })

        return { gems, metals }
    }

    /**
     * Fallback manual raycast click if canvas click didn't route through `PickingPlugin`.
     */
    handleCanvasClick(event, camera, scene, canvas) {
        if (!canvas || !camera || !scene) return null

        const rect = canvas.getBoundingClientRect()
        this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
        this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1

        this.raycaster.setFromCamera(this.pointer, camera)

        const targets = []
        const root = scene.modelRoot || scene
        root.traverse((obj) => {
            if (obj.isMesh && obj.visible && !isGroundObject(obj)) {
                targets.push(obj)
            }
        })

        const hits = this.raycaster.intersectObjects(targets, false)
        const hitMesh = hits.length > 0 ? hits[0].object : null
        this.selectMesh(hitMesh)
        return hitMesh
    }

    selectMesh(mesh, notify = true) {
        if (this.selectedMesh === mesh) return
        this.selectedMesh = mesh || null

        if (this._pickingPlugin) {
            const prevSuppress = this._suppressPickEvent
            this._suppressPickEvent = !notify
            try {
                if (typeof this._pickingPlugin.setSelectedObject === 'function') {
                    this._pickingPlugin.setSelectedObject(this.selectedMesh, false)
                } else {
                    this._pickingPlugin.picker?.setSelected?.(this.selectedMesh, false)
                }
            } finally {
                this._suppressPickEvent = prevSuppress
            }
        }
        if (notify) {
            this._onSelectionChange?.(this.selectedMesh)
        }
    }

    /**
     * Select and outline multiple meshes simultaneously (e.g. "Select all 16 like this").
     */
    selectMeshes(meshes = [], notify = false) {
        const list = (Array.isArray(meshes) ? meshes : []).filter((m) => m?.isMesh)
        this.selectedMesh = list[0] || null
        const prevSuppress = this._suppressPickEvent
        this._suppressPickEvent = !notify
        try {
            if (this._pickingPlugin?.picker?.setSelected) {
                this._pickingPlugin.picker.setSelected(list.length > 0 ? list : null, false)
            } else if (this._pickingPlugin?.setSelectedObject) {
                this._pickingPlugin.setSelectedObject(this.selectedMesh, false)
            }
        } finally {
            this._suppressPickEvent = prevSuppress
        }
        if (notify) {
            this._onSelectionChange?.(this.selectedMesh)
        }
    }

    clearSelection(notify = false) {
        this.selectMesh(null, notify)
        this._pickingPlugin?.clearSelection?.()
    }

    getColorHex(hexOrColor) {
        return new Color(hexOrColor)
    }

    dispose() {
        if (this._bvhIdleHandle) {
            clearTimeout(this._bvhIdleHandle)
            this._bvhIdleHandle = null
        }
        if (this._pickingPlugin && this._pickingHandler) {
            this._pickingPlugin.removeEventListener?.('selectedObjectChanged', this._pickingHandler)
        }
        this._pickingPlugin = null
        this._outlinePlugin = null
        this._onSelectionChange = null
        this.selectedMesh = null
        this._meshCategories.clear()
    }
}
