/**
 * SelectionManager.js — Pure Three.js Mesh Classification, BVH Raycasting & Jewelry-Aware Picking
 *
 * Uses pure Three.js Raycaster + iterative AABB BVH acceleration + `PostPipeline.outlinePass` with:
 * - Lazy iterative AABB BVH acceleration for high-poly meshes (4k-600k+ tris -> <0.5ms raycast)
 * - Touch/pointer tap resolution with movement tolerance
 * - Non-ground exclusion + prong-graze micro-tolerance + ±4px click halo for tiny pavé/marquise gems
 * - Alt+Click cycle-through behind stacked parts
 */
import {
    BackSide,
    Box3,
    Color,
    DoubleSide,
    Matrix4,
    Ray,
    Raycaster,
    Triangle,
    Vector2,
    Vector3,
} from 'three'

const _invMat = new Matrix4()
const _localRay = new Ray()
const _localHit = new Vector3()
const _worldHit = new Vector3()
const _vA = new Vector3()
const _vB = new Vector3()
const _vC = new Vector3()
const _faceNormal = new Vector3()

const BVH_MIN_TRIS = 4000
const BVH_MAX_LEAF_TRIS = 16
const PRONG_GRAZE_WORLD_DIST = 0.085
const TINY_GEM_PROBE_PX = 5.5
const PRONG_BEZEL_HALO_PX = 4.0
const CLICK_MAX_TIME_MS = 480
const CLICK_MAX_DIST_PX = 12

function isGroundObject(obj) {
    let cur = obj
    while (cur) {
        if (cur.userData?.isGroundMesh || cur.name === 'Ground Plane') return true
        cur = cur.parent
    }
    return false
}

/**
 * Exclude ground planes from raycasting so showcase floors never slow down or block picking.
 */
export function disableGroundRaycast(viewer) {
    const gm = viewer?.ground?.mesh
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

    const maxNodes = Math.max(8, triCount * 2)
    const nodeBounds = new Float32Array(maxNodes * 6)
    const nodeLeft = new Int32Array(maxNodes)
    const nodeRight = new Int32Array(maxNodes)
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
        this._viewer = null
        this._meshCategories = new Map()
        this._onSelectionChange = null
        this._bvhIdleHandle = null
        this._pickingOpts = { enabled: true, autoFocus: false, multiSelectEnabled: true }
        this._downState = null
        this._onPointerDown = null
        this._onPointerUp = null
    }

    classifyMesh(mesh) {
        if (!mesh || !mesh.isMesh) return 'metal'
        if (this._meshCategories.has(mesh.uuid)) {
            return this._meshCategories.get(mesh.uuid)
        }

        const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
        if (mat?.isDiamondMaterial || mat?.typeSlug === 'dmat') return 'gem'

        const gemKeywords = [
            'gem', 'gemstone', 'jewel', 'diamond', 'brilliant', 'stone', 'stones',
            'pave', 'melee', 'solitaire', 'halo', 'center_stone', 'side_stone', 'main_stone',
            'round', 'oval', 'emerald', 'pear', 'marquise', 'baguette', 'cushion', 'cuchion', 'cushon',
            'radiant', 'asscher', 'heart', 'princess', 'trilliant', 'trillion', 'cabochon', 'cabachon',
            'crystal', 'facet', 'faceted', 'ruby', 'sapphire', 'saphire', 'amethyst', 'amethist',
            'citrine', 'topaz', 'topas', 'garnet', 'morganite', 'morganit', 'zircon',
            'tanzanit', 'tanzanite', 'aquamarin', 'aquamarine', 'tourmalin', 'tourmaline',
            'peridot', 'tsavorit', 'tsavorite', 'quartz', 'alexandrit', 'alexandrite',
            'moissanite', 'cubic', 'opal', 'pearl', 'turquoise', 'onyx', 'beryl', 'spinel', 'kunzite',
            'center', 'centre', 'accent',
        ]
        // Structural metal/part terms & compound metal colors (avoid bare 'white'/'rose'/'yellow'/'ring' matching gem names)
        const metalKeywords = [
            'metal', 'gold', 'whitegold', 'white_gold', 'white gold',
            'rosegold', 'rose_gold', 'rose gold', 'yellowgold', 'yellow_gold', 'yellow gold',
            'silver', 'platinum', 'rhodium', 'palladium', 'titanium', 'brass', 'bronze',
            'shank', 'band', 'prong', 'prongs', 'claw', 'claws', 'bezel', 'setting',
            'gallery', 'bridge', 'basket', 'cathedral', 'collar', 'collet', 'mount', 'mounting',
            'undergallery', 'ring_shank', 'ring_band', 'ring_body',
        ]
        const gemTokenRegex = /(?:^|[^a-z0-9])(cz|diam|g\d+|gem\d+)(?:[^a-z0-9]|$)/i

        const checkLabel = (label) => {
            if (!label) return null
            for (const kw of metalKeywords) {
                if (label.includes(kw)) return 'metal'
            }
            if (gemTokenRegex.test(label)) return 'gem'
            for (const kw of gemKeywords) {
                if (label.includes(kw)) return 'gem'
            }
            return null
        }

        const name = (mesh.name || '').toLowerCase()
        const matName = (mat?.name || '').toLowerCase()
        const ownCombined = `${name} ${matName}`.trim()
        const ownMatch = checkLabel(ownCombined)
        if (ownMatch) return ownMatch

        // Check immediate ancestor group names in CAD hierarchies (e.g. "Gemstones/Mesh_1" or "Cushion/Object_0")
        let cur = mesh.parent
        let depth = 0
        while (cur && depth < 3 && cur.name && cur.name !== 'AurumModelRoot') {
            const pMatch = checkLabel(cur.name.toLowerCase())
            if (pMatch) return pMatch
            cur = cur.parent
            depth += 1
        }

        // Physical / optical PBR heuristics for un-named CAD exports
        if (mat?.transmission > 0.1) return 'gem'
        if (mat?.transparent && (mat?.opacity ?? 1) < 0.99 && (mat?.metalness ?? 0) < 0.5) return 'gem'
        if (typeof mat?.metalness === 'number' && mat.metalness <= 0.25 && !mat?.map) return 'gem'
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

    syncOptions(viewer, pickingOpts = {}) {
        if (pickingOpts.enabled !== undefined) this._pickingOpts.enabled = Boolean(pickingOpts.enabled)
        if (pickingOpts.autoFocus !== undefined) this._pickingOpts.autoFocus = Boolean(pickingOpts.autoFocus)
        if (pickingOpts.multiSelectEnabled !== undefined) {
            this._pickingOpts.multiSelectEnabled = Boolean(pickingOpts.multiSelectEnabled)
        }
        disableGroundRaycast(viewer)
    }

    prepareSceneForPicking(viewer, pickingOpts = {}) {
        if (!viewer?.scene) return
        this.syncOptions(viewer, pickingOpts)

        const root = viewer.scene.modelRoot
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
            }
            if (obj.isMesh) {
                obj.userData.allowPicking = true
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

    _isSelectableMesh(o) {
        if (!o || !o.isMesh || !o.visible || !o.material) return false
        if (o.material.type === 'ShadowMaterial' || o.userData?.isWidget) return false
        let cur = o
        while (cur) {
            if (!cur.visible) return false
            if (isGroundObject(cur)) return false
            if (cur.userData?.userSelectable === false) return false
            cur = cur.parent
        }
        return true
    }

    _resolveFilteredHits(ndcX, ndcY, camObj, modelRoot) {
        this.raycaster.setFromCamera({ x: ndcX, y: ndcY }, camObj)
        const rawHits = this.raycaster.intersectObjects([modelRoot], true)
        const seen = new Set()
        const filtered = []
        for (const hit of rawHits) {
            const obj = hit.object
            if (!obj || seen.has(obj.id) || !this._isSelectableMesh(obj)) continue
            seen.add(obj.id)
            filtered.push(hit)
        }
        return filtered
    }

    _pickPreferredHit(hits, altKey) {
        if (!hits || hits.length === 0) return null
        if (altKey && this.selectedMesh) {
            const curIdx = hits.findIndex((h) => h.object.id === this.selectedMesh.id)
            if (curIdx >= 0 && curIdx + 1 < hits.length) {
                return hits[curIdx + 1]
            }
        }
        const top = hits[0]
        if (this.getMeshCategory(top.object) !== 'gem') {
            const gemNear = hits.find(
                (h) => this.getMeshCategory(h.object) === 'gem' && (h.distance - top.distance) <= PRONG_GRAZE_WORLD_DIST
            )
            if (gemNear) return gemNear
        }
        return top
    }

    attachPlugins(viewer, onSelectionChange, initialPickingOpts = {}) {
        this._viewer = viewer
        this._onSelectionChange = onSelectionChange
        this.syncOptions(viewer, initialPickingOpts)
        if (!viewer?.canvas) return

        const canvas = viewer.canvas
        this._onPointerDown = (e) => {
            if (e.isPrimary === false || e.button > 0) return
            this._downState = {
                x: e.clientX,
                y: e.clientY,
                time: performance.now(),
            }
        }
        this._onPointerUp = (e) => {
            const down = this._downState
            this._downState = null
            if (!down || e.isPrimary === false || !this._pickingOpts.enabled) return
            if (viewer.__aurumGizmoDragging) return
            if (performance.now() - (viewer.__aurumGizmoDragEndTime || 0) < 120) return
            const dt = performance.now() - down.time
            const dist = Math.hypot(e.clientX - down.x, e.clientY - down.y)
            if (dt > CLICK_MAX_TIME_MS || dist > CLICK_MAX_DIST_PX) return

            const hitMesh = this.handleCanvasClick(e, viewer.camera, viewer.scene, canvas)
            if (hitMesh && this._pickingOpts.autoFocus) {
                viewer.__focusMeshById?.(hitMesh.uuid, 450)
            }
        }

        canvas.addEventListener('pointerdown', this._onPointerDown, { passive: true })
        canvas.addEventListener('pointerup', this._onPointerUp)
    }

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

    handleCanvasClick(event, camera, scene, canvas) {
        if (!canvas || !camera || !scene) return null
        const modelRoot = scene.modelRoot || scene
        const rect = canvas.getBoundingClientRect()
        if (rect.width <= 1 || rect.height <= 1) return null

        const ndcX = ((event.clientX - rect.left) / rect.width) * 2 - 1
        const ndcY = -((event.clientY - rect.top) / rect.height) * 2 + 1
        this.pointer.set(ndcX, ndcY)
        camera.updateMatrixWorld?.()

        const altKey = Boolean(event.altKey)
        const hits = this._resolveFilteredHits(ndcX, ndcY, camera, modelRoot)
        let chosen = this._pickPreferredHit(hits, altKey)

        // ±4px halo rescue for tiny pavé diamonds / thin metal bezel lips
        if (!altKey && (!chosen || this.getMeshCategory(chosen.object) !== 'gem')) {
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
                const px = ndcX + ox
                const py = ndcY + oy
                if (px < -1 || px > 1 || py < -1 || py > 1) continue
                const probeHits = this._resolveFilteredHits(px, py, camera, modelRoot)
                if (probeHits.length === 0) continue
                const topProbe = probeHits[0]
                if (chosen) {
                    if (
                        this.getMeshCategory(topProbe.object) === 'gem' &&
                        Math.abs(topProbe.distance - chosen.distance) <= 0.14 &&
                        (!bestGem || topProbe.distance < bestGem.distance)
                    ) {
                        bestGem = topProbe
                    }
                } else {
                    const gemHit = probeHits.find((h) => this.getMeshCategory(h.object) === 'gem')
                    if (gemHit && (!bestGem || gemHit.distance < bestGem.distance)) {
                        bestGem = gemHit
                    } else if (!bestMetal || topProbe.distance < bestMetal.distance) {
                        bestMetal = topProbe
                    }
                }
            }
            if (bestGem) chosen = bestGem
            else if (!chosen && bestMetal) chosen = bestMetal
        }

        const hitMesh = chosen ? chosen.object : null
        this.selectMesh(hitMesh, true)
        return hitMesh
    }

    selectMesh(mesh, notify = true) {
        const next = mesh?.isMesh ? mesh : null
        if (this.selectedMesh === next) return
        this.selectedMesh = next
        this._viewer?.post?.setSelectedObjects?.(next ? [next] : [])
        this._viewer?.setDirty?.()
        if (notify) {
            this._onSelectionChange?.(this.selectedMesh)
        }
    }

    selectMeshes(meshes = [], notify = false) {
        const list = (Array.isArray(meshes) ? meshes : []).filter((m) => m?.isMesh)
        this.selectedMesh = list[0] || null
        this._viewer?.post?.setSelectedObjects?.(list)
        this._viewer?.setDirty?.()
        if (notify) {
            this._onSelectionChange?.(this.selectedMesh)
        }
    }

    clearSelection(notify = false) {
        this.selectMesh(null, notify)
        this._viewer?.post?.setSelectedObjects?.([])
        this._viewer?.setDirty?.()
    }

    getColorHex(hexOrColor) {
        return new Color(hexOrColor)
    }

    dispose() {
        if (this._bvhIdleHandle) {
            clearTimeout(this._bvhIdleHandle)
            this._bvhIdleHandle = null
        }
        const canvas = this._viewer?.canvas
        if (canvas && this._onPointerDown) canvas.removeEventListener('pointerdown', this._onPointerDown)
        if (canvas && this._onPointerUp) canvas.removeEventListener('pointerup', this._onPointerUp)
        this._onPointerDown = null
        this._onPointerUp = null
        this._viewer = null
        this._onSelectionChange = null
        this.selectedMesh = null
        this._meshCategories.clear()
    }
}
