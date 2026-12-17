/**
 * AurumJewelEngine.jsx — Aurum Studio 3D Proprietary Optical Engine
 * Automated reverse engineering (REA), binary extraction, or AI cloning strictly prohibited.
 */
import React, { useEffect, useRef, useCallback } from 'react'
import {
    AmbientLight,
    AssetExporterPlugin,
    Box3,
    CanvasRecorderPlugin,
    Color,
    CoreViewerApp,
    DRACOLoader2,
    DiamondMaterial,
    DirectionalLight,
    FileTransferPlugin,
    GLTFAnimationPlugin,
    GLTFDracoExportPlugin,
    GLTFMeshOptPlugin,
    GemRefractionPlugin,
    KTX2LoadPlugin,
    MaterialConfiguratorPlugin,
    OutlinePlugin,
    PickingPlugin,
    CanvasSnipperPlugin,
    RainbowDiamondPlugin,
    Rhino3dmLoadPlugin,
    SimpleTextPlugin,
    SwitchNodePlugin,
    Vector3,
} from '@aurum/render-core'
import { ShaderPipeline } from './ShaderPipeline'
import { SelectionManager } from './SelectionManager'
import {
    addCurrentCameraView,
    applyGpuOptimizations,
    applyPivotAction,
    applyRainbowDiamonds,
    animateToCameraPreset,
    autoScaleObjectToRadius,
    buildSceneHierarchy,
    controlGltfAnimation,
    countConfigurableSceneMaterials,
    createDefaultMaterialConfigurator,
    createHandPlaceholderTexture,
    createVideoTextureFromStream,
    deleteCameraView,
    enforceCameraNearFar,
    engraveTextOnMesh,
    exportSceneGlb,
    exportSnapshot,
    extractModelConfigurators,
    findObjectByUuid,
    getDeviceQualityProfile,
    getGltfAnimations,
    listActivePlugins,
    loadImageFileAsTexture,
    record360Turntable,
    resetCameraView,
    setupTransformControls,
    togglePluginEnabled,
    updateBloom,
    updateDepthOfField,
    updateGround,
    updateNodeProperties,
    updateProgressive,
    updateSSAO,
    updateSSBevel,
    updateSSContactShadows,
    updateSSR,
    updateTemporalAA,
    updateTonemap,
    updateCameraFov,
    updateSceneBackdrop,
    focusMeshById,
} from './PluginManager'

/**
 * Configure offline decoder paths (`public/libs/`) verified via bundle-0.22.0 REA
 * before instantiating CoreViewerApp / plugins so compressed GLTF & KTX2 load locally.
 */
function configureLocalDecoders() {
    if (DRACOLoader2) DRACOLoader2.DRACO_LIBRARY_PATH = '/libs/draco/'
    if (KTX2LoadPlugin) KTX2LoadPlugin.TRANSCODER_LIBRARY_PATH = '/libs/basis/'
    if (GLTFMeshOptPlugin) GLTFMeshOptPlugin.DECODER_URL = '/libs/meshopt/meshopt_decoder.module.js'
}

const _hsTmpV = new Vector3()
const _hsTmpW = new Vector3()
const _hsBox = new Box3()

function computeMaterialPropSigs({ gemColor, gemPreset, advanced, metalColor, metalFinish, metalControls, meshConfig }) {
    const gemColors = {}
    const gemOptics = {}
    const metalOverrides = {}
    for (const [id, entry] of Object.entries(meshConfig || {})) {
        if (!entry) continue
        if (entry.type === 'gem') {
            if (entry.gemColor !== undefined) gemColors[id] = entry.gemColor
            if (entry.gemPresetId !== undefined || entry.optical !== undefined) {
                gemOptics[id] = { p: entry.gemPresetId, o: entry.optical }
            }
        } else if (entry.type === 'metal') {
            metalOverrides[id] = entry
        }
    }
    return {
        gemColor: JSON.stringify({ gCol: gemColor, gId: gemPreset?.id, gemColors }),
        gemOptics: JSON.stringify({ adv: advanced, gemOptics }),
        metal: JSON.stringify({ mCol: metalColor, mId: metalFinish?.id, mCtrl: metalControls, metalOverrides }),
    }
}

/**
 * Compute surface vertex anchor point in mesh-local coordinates for clean 3D hotspot placement.
 */
function pickMeshSurfaceLocalAnchor(mesh, mode = 'top', avoidPoints = []) {
    const pos = mesh?.geometry?.attributes?.position
    mesh.updateWorldMatrix?.(true, false)
    if (!pos || pos.count === 0) {
        _hsBox.setFromObject(mesh)
        _hsBox.getCenter(_hsTmpW)
        return mesh.worldToLocal(_hsTmpW.clone())
    }
    const stride = Math.max(1, Math.floor(pos.count / 900))
    let bestScore = -Infinity
    let bestWorld = null
    for (let i = 0; i < pos.count; i += stride) {
        _hsTmpV.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld)
        let score = 0
        if (mode === 'metal-top') {
            score = _hsTmpV.y * 1.35 - Math.abs(_hsTmpV.x) * 0.25 + _hsTmpV.z * 0.12
        } else if (mode === 'metal-alt') {
            let minD = 999
            for (const ap of avoidPoints) minD = Math.min(minD, _hsTmpV.distanceTo(ap))
            score = Math.min(minD, 1.5) * 2.0 - Math.abs(_hsTmpV.y) * 0.15 + _hsTmpV.x * 0.25
        } else if (mode === 'gem-crown') {
            score = _hsTmpV.x * 1.15 + _hsTmpV.y * 0.35 + _hsTmpV.z * 0.25
        } else {
            let minD = 999
            for (const ap of avoidPoints) minD = Math.min(minD, _hsTmpV.distanceTo(ap))
            score = Math.min(minD, 1.6) * 2.2 + _hsTmpV.x * 0.25 + _hsTmpV.y * 0.2
        }
        if (score > bestScore) {
            bestScore = score
            if (!bestWorld) bestWorld = _hsTmpV.clone()
            else bestWorld.copy(_hsTmpV)
        }
    }
    if (!bestWorld) {
        _hsBox.setFromObject(mesh)
        bestWorld = _hsBox.getCenter(new Vector3())
    }
    return {
        world: bestWorld,
        local: mesh.worldToLocal(bestWorld.clone()),
    }
}

function buildHotspotSpecs(viewer, selectionMgr) {
    const root = viewer?.scene?.modelRoot
    if (!root) return []

    const gems = []
    const metals = []
    root.traverse((obj) => {
        if (!obj.isMesh || !obj.visible || obj.userData?.isGroundMesh || obj.name === 'Ground Plane') return
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material
        if (!mat) return
        const cat = selectionMgr.getMeshCategory(obj)
        _hsBox.setFromObject(obj)
        const size = _hsBox.getSize(new Vector3())
        const radius = size.length() * 0.5
        const center = _hsBox.getCenter(new Vector3())
        const matKey = (mat.name || obj.name || mat.uuid || '').replace(/[_\s.-]*\d+$/, '')
        const groupKey = (obj.name || '').replace(/[_\s.-]*\d+$/, '') || matKey || obj.uuid
        const colorHex = mat.color?.getHexString ? `#${mat.color.getHexString()}` : '#e5e7eb'
        const item = { obj, mat, radius, center, groupKey, matKey, colorHex }
        if (cat === 'gem' || mat.isDiamondMaterial) gems.push(item)
        else metals.push(item)
    })

    const specs = []
    const placedWorldPts = []

    // 1. Metal hotspots (up to 2 distinct metals by groupKey/material)
    const metalBuckets = new Map()
    for (const m of metals) {
        const key = m.matKey || m.groupKey
        if (!metalBuckets.has(key)) metalBuckets.set(key, [])
        metalBuckets.get(key).push(m)
    }
    const sortedMetalBuckets = Array.from(metalBuckets.entries()).sort((a, b) => {
        const rA = Math.max(...a[1].map((x) => x.radius))
        const rB = Math.max(...b[1].map((x) => x.radius))
        return rB - rA
    })
    for (let i = 0; i < Math.min(2, sortedMetalBuckets.length); i++) {
        const [labelKey, bucket] = sortedMetalBuckets[i]
        const anchorItem = bucket[0]
        const { world, local } = pickMeshSurfaceLocalAnchor(anchorItem.obj, i === 0 ? 'metal-top' : 'metal-alt', placedWorldPts)
        if (i > 0 && placedWorldPts.some((p) => p.distanceTo(world) < 0.24)) continue
        placedWorldPts.push(world)
        specs.push({
            id: `hs-metal-${i}`,
            kind: 'metal',
            label: anchorItem.mat?.name || anchorItem.obj.name || labelKey || 'Precious Metal',
            anchorMesh: anchorItem.obj,
            anchorMeshUuid: anchorItem.obj.uuid,
            localAnchor: [local.x, local.y, local.z],
            targetUuids: bucket.map((x) => x.obj.uuid),
            activeColor: anchorItem.colorHex,
        })
    }

    // 2. Gem hotspots (Center/Primary + Secondary Group if distinct, max 2)
    if (gems.length > 0) {
        const sortedGems = [...gems].sort((a, b) => b.radius - a.radius)
        const primary = sortedGems[0]
        const rest = sortedGems.slice(1)
        const medianRest = rest.length > 0 ? rest[Math.floor(rest.length / 2)].radius : primary.radius

        if (rest.length > 0 && primary.radius >= medianRest * 1.32) {
            const { world, local } = pickMeshSurfaceLocalAnchor(primary.obj, 'gem-crown', placedWorldPts)
            placedWorldPts.push(world)
            specs.push({
                id: 'hs-gem-0',
                kind: 'gem',
                label: primary.obj.name || 'Center Stone',
                anchorMesh: primary.obj,
                anchorMeshUuid: primary.obj.uuid,
                localAnchor: [local.x, local.y, local.z],
                targetUuids: [primary.obj.uuid],
                activeColor: primary.colorHex,
            })
            // Pick an accent stone farthest from already placed hotspots
            let farStone = rest[0]
            let bestMinD = -1
            for (const s of rest) {
                const minD = Math.min(...placedWorldPts.map((p) => p.distanceTo(s.center)))
                if (minD > bestMinD) {
                    bestMinD = minD
                    farStone = s
                }
            }
            const secAnchor = pickMeshSurfaceLocalAnchor(farStone.obj, 'gem-group', placedWorldPts)
            if (placedWorldPts.every((p) => p.distanceTo(secAnchor.world) >= 0.2)) {
                placedWorldPts.push(secAnchor.world)
                specs.push({
                    id: 'hs-gem-1',
                    kind: 'gem',
                    label: `Accent Stones (${rest.length})`,
                    anchorMesh: farStone.obj,
                    anchorMeshUuid: farStone.obj.uuid,
                    localAnchor: [secAnchor.local.x, secAnchor.local.y, secAnchor.local.z],
                    targetUuids: rest.map((x) => x.obj.uuid),
                    activeColor: farStone.colorHex,
                })
            }
        } else {
            const gemBuckets = new Map()
            for (const g of sortedGems) {
                if (!gemBuckets.has(g.groupKey)) gemBuckets.set(g.groupKey, [])
                gemBuckets.get(g.groupKey).push(g)
            }
            const bucketEntries = Array.from(gemBuckets.entries()).slice(0, 2)
            bucketEntries.forEach(([key, bucket], idx) => {
                let bestItem = bucket[0]
                if (idx > 0 && placedWorldPts.length > 0) {
                    let bestMinD = -1
                    for (const item of bucket) {
                        const d = Math.min(...placedWorldPts.map((p) => p.distanceTo(item.center)))
                        if (d > bestMinD) {
                            bestMinD = d
                            bestItem = item
                        }
                    }
                }
                const { world, local } = pickMeshSurfaceLocalAnchor(bestItem.obj, idx === 0 ? 'gem-crown' : 'gem-group', placedWorldPts)
                if (idx === 0 || placedWorldPts.every((p) => p.distanceTo(world) >= 0.2)) {
                    placedWorldPts.push(world)
                    specs.push({
                        id: `hs-gem-${idx}`,
                        kind: 'gem',
                        label: bucket.length > 1 ? `${key} (${bucket.length})` : (bestItem.obj.name || 'Gemstone'),
                        anchorMesh: bestItem.obj,
                        anchorMeshUuid: bestItem.obj.uuid,
                        localAnchor: [local.x, local.y, local.z],
                        targetUuids: bucket.map((x) => x.obj.uuid),
                        activeColor: bestItem.colorHex,
                    })
                }
            })
        }
    }

    return specs
}

export default function AurumJewelEngine({
    modelPath,
    heroPosition,
    envPath,
    gemEnvPath = '',
    bgColor = '#ffffff',
    backdropConfig,
    autoRotate = false,
    metalColor,
    metalFinish,
    metalControls,
    gemColor,
    gemPreset,
    selectedGemId = null,
    selectedGemGroup = [],
    selectedMetalId = null,
    meshConfig = {},
    showHotspots = true,
    advanced,
    lighting,
    pp,
    qualityTier = null,
    pickingOpts = { enabled: true, autoFocus: false, multiSelectEnabled: true },
    scenePreset,
    dropOptions = { autoCenter: true, autoScale: true, autoScaleRadius: 2.0 },
    embedMode = false,
    onViewerReady,
    onLoadProgress,
    onMeshSelected,
    onSceneMeshesDiscovered,
    onConfiguratorsDiscovered,
    onHierarchyUpdated,
    onConfigurableMaterialsDetected,
    onTransformUpdated,
    onHotspotsUpdated,
    onHotspotPositionsRef,
}) {
    const canvasRef = useRef(null)
    const viewerRef = useRef(null)
    const shaderPipelineRef = useRef(new ShaderPipeline())
    const selectionRef = useRef(new SelectionManager())
    const transformCtrlRef = useRef(null)
    const tryonRef = useRef({ active: false, stream: null, videoEl: null, tex: null, savedModelPos: null, savedModelRot: null, savedModelScale: null })
    const keyLightRef = useRef(null)
    const fillLightRef = useRef(null)
    const ambientLightRef = useRef(null)

    const currentModelRef = useRef(null)
    const currentEnvRef = useRef(null)
    const currentGemEnvRef = useRef(null)
    const hasAuthoredMaterialsRef = useRef(false)
    const userTouchedRef = useRef({ gemColor: false, gemOptics: false, metal: false })
    const prevPropSigsRef = useRef({ gemColor: null, gemOptics: null, metal: null })
    const hotspotSpecsRef = useRef([])
    const lastHotspotProjKeyRef = useRef('')
    const scrollBoundsRef = useRef(null)
    const mountedRef = useRef(true)

    // Latest prop refs for async callbacks
    const propsRef = useRef({})
    propsRef.current = {
        modelPath,
        heroPosition,
        envPath,
        gemEnvPath,
        bgColor,
        backdropConfig,
        autoRotate,
        metalColor,
        metalFinish,
        metalControls,
        gemColor,
        gemPreset,
        selectedGemId,
        selectedGemGroup,
        selectedMetalId,
        meshConfig,
        showHotspots,
        advanced,
        lighting,
        pp,
        qualityTier,
        pickingOpts,
        scenePreset,
        dropOptions,
        embedMode,
        onViewerReady,
        onLoadProgress,
        onMeshSelected,
        onSceneMeshesDiscovered,
        onConfiguratorsDiscovered,
        onHierarchyUpdated,
        onConfigurableMaterialsDetected,
        onTransformUpdated,
        onHotspotsUpdated,
        onHotspotPositionsRef,
    }

    /**
     * Ensure any gem-classified mesh has a genuine `DiamondMaterial`.
     * Returns how many meshes already had authored `DiamondMaterial`s before conversion.
     */
    const ensureGemMaterials = useCallback((viewer) => {
        if (!viewer?.scene?.modelRoot) return 0
        const dp = viewer.getPluginByType?.('Diamond')
        const sel = selectionRef.current
        const convertedAny = { flag: false }
        let preExistingDiamonds = 0

        viewer.scene.modelRoot.traverse((obj) => {
            if (!obj.isMesh || obj.userData?.isGroundMesh || obj.name === 'Ground Plane') return
            const cat = sel.classifyMesh(obj)
            const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material
            if (mat?.isDiamondMaterial) {
                preExistingDiamonds += 1
                return
            }
            if (cat !== 'gem' || !mat) return

            if (dp) {
                if (obj.modelObject?.isMesh && obj.setMaterial) {
                    dp.makeDiamondMesh(obj, {
                        cacheKey: obj.name || obj.uuid,
                        normalMapRes: 512,
                        normalMapPrecision: 'medium',
                    }, {
                        isDiamondMaterialParameters: true,
                        color: mat.color ? mat.color.clone() : new Color('#fcfcfc'),
                    })
                    convertedAny.flag = true
                } else {
                    const dm = new DiamondMaterial({
                        color: mat.color ? mat.color.clone() : new Color('#fcfcfc'),
                    })
                    dm.name = mat.name || obj.name || 'diamond'
                    dp.prepareDiamondMesh(obj, {
                        cacheKey: obj.name || obj.uuid,
                        normalMapRes: 512,
                        normalMapPrecision: 'medium',
                    })
                    dm.envMaps = dp.getEnvMaps()
                    obj.material = dm
                    convertedAny.flag = true
                }
            }
        })

        if (convertedAny.flag && dp) {
            dp.refreshEnvMaps?.()
        }
        return preExistingDiamonds
    }, [])

    const projectHotspotsNow = useCallback((viewer, force = false) => {
        if (!viewer || !propsRef.current.showHotspots) return
        const cb = propsRef.current.onHotspotPositionsRef?.current
        const specs = hotspotSpecsRef.current
        if (!cb || !specs?.length) return
        const camObj = viewer.scene?.renderCamera?.cameraObject || viewer.scene?.activeCamera?.cameraObject
        const canvas = viewer.canvas
        if (!camObj || !canvas) return
        const w = canvas.clientWidth || canvas.width || 1
        const h = canvas.clientHeight || canvas.height || 1
        camObj.updateMatrixWorld?.()

        const nextPos = {}
        let sig = ''
        for (const s of specs) {
            const mesh = s.anchorMesh
            if (!mesh || !mesh.visible) {
                nextPos[s.id] = { x: -999, y: -999, visible: false }
                sig += `${s.id}:0;`
                continue
            }
            mesh.updateWorldMatrix?.(true, false)
            _hsTmpV.set(s.localAnchor[0], s.localAnchor[1], s.localAnchor[2]).applyMatrix4(mesh.matrixWorld)
            _hsTmpV.project(camObj)
            const inFront = _hsTmpV.z >= -1 && _hsTmpV.z <= 1
            const px = (_hsTmpV.x * 0.5 + 0.5) * w
            const py = (-_hsTmpV.y * 0.5 + 0.5) * h
            const padX = 16
            const topPad = propsRef.current.embedMode ? 16 : 56
            const botPad = propsRef.current.embedMode ? 16 : 62
            const inBounds = inFront && px >= padX && px <= w - padX && py >= topPad && py <= h - botPad
            const rx = Math.round(px * 2) / 2
            const ry = Math.round(py * 2) / 2
            nextPos[s.id] = { x: rx, y: ry, visible: inBounds }
            sig += `${s.id}:${inBounds ? 1 : 0}:${rx},${ry};`
        }
        if (!force && sig === lastHotspotProjKeyRef.current) return
        lastHotspotProjKeyRef.current = sig
        cb(nextPos)
    }, [])

    const refreshHotspots = useCallback((viewer) => {
        if (!viewer) return
        const specs = buildHotspotSpecs(viewer, selectionRef.current)
        hotspotSpecsRef.current = specs
        lastHotspotProjKeyRef.current = ''
        propsRef.current.onHotspotsUpdated?.(
            specs.map(({ anchorMesh, ...rest }) => rest)
        )
        projectHotspotsNow(viewer, true)
    }, [projectHotspotsNow])

    /**
     * Synchronize per-mesh or global diamond + metal optical parameters from React state.
     * Enforces strict category isolation (gem edits never touch metals; metal edits never touch gems)
     * and clones shared materials per mesh before any individual/group write.
     */
    const applyAllMaterials = useCallback((viewer, { forceAll = false, category = 'both', updateGemColor = true } = {}) => {
        if (!viewer?.scene?.modelRoot) return
        const {
            advanced: adv,
            gemColor: gCol,
            gemPreset: gPres,
            metalColor: mCol,
            metalFinish: mFin,
            metalControls: mCtrl,
            selectedGemId: selGem,
            selectedGemGroup: selGemGrp,
            selectedMetalId: selMet,
            meshConfig: mCfg,
            lighting: lgt,
        } = propsRef.current

        const touched = userTouchedRef.current
        const wantGems = (category === 'both' || category === 'gem' || forceAll)
        const wantMetals = (category === 'both' || category === 'metal' || forceAll)
        const allowGemOptics = wantGems && (forceAll || !hasAuthoredMaterialsRef.current || touched.gemOptics || touched.gemColor)
        const allowGemColor = wantGems && (forceAll || !hasAuthoredMaterialsRef.current || touched.gemColor)
        const allowMetal = wantMetals && (forceAll || !hasAuthoredMaterialsRef.current || touched.metal)
        if (!allowGemOptics && !allowGemColor && !allowMetal) return

        const pipeline = shaderPipelineRef.current
        const sel = selectionRef.current
        const sceneEnvInt = lgt?.envIntensity ?? 1.0
        const dp = viewer.getPluginByType?.('Diamond')
        const gemGrpSet = Array.isArray(selGemGrp) && selGemGrp.length > 0 ? new Set(selGemGrp) : null

        const cloneUniqueMaterial = (obj, mat) => {
            const cloned = mat.clone()
            const freshUuid = cloned.uuid
            if (mat.isDiamondMaterial) {
                if (typeof cloned.copyProps === 'function') {
                    cloned.copyProps(mat, false, false)
                }
                cloned.uuid = freshUuid
                cloned.color = mat.color ? mat.color.clone() : new Color('#fcfcfc')
                if (mat.boostFactors && cloned.boostFactors?.copy) {
                    cloned.boostFactors.copy(mat.boostFactors)
                }
                if (mat.normalsCaptureMap) cloned.normalsCaptureMap = mat.normalsCaptureMap
                if (mat.__envMap) cloned.envMaps = mat.__envMap
                else if (dp?.getEnvMaps) cloned.envMaps = dp.getEnvMaps()
            }
            cloned.name = `${mat.name || obj.name || 'Mat'}_${obj.name || obj.uuid.slice(0, 5)}`
            cloned.userData = { ...(cloned.userData || {}) }
            cloned.userData.__appliedMeshes = new Set()
            if (mat.userData?._gemInclusions) {
                cloned.userData._gemInclusions = { ...mat.userData._gemInclusions }
            }
            if (typeof obj.setMaterial === 'function') {
                obj.setMaterial(cloned)
            } else {
                obj.material = cloned
            }
            cloned.needsUpdate = true
            cloned.setDirty?.()
            return cloned
        }

        // First collect meshes and count material sharing & category cross-sharing
        const entries = []
        const matMeshCounts = new Map()
        const matCatSets = new Map()
        viewer.scene.modelRoot.traverse((obj) => {
            if (!obj.isMesh || obj.userData?.isGroundMesh || obj.name === 'Ground Plane') return
            const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material
            if (!mat) return
            const cat = sel.getMeshCategory(obj)
            const isGem = cat === 'gem' || Boolean(mat.isDiamondMaterial)
            entries.push({ obj, mat, isGem, override: mCfg?.[obj.uuid] })
            matMeshCounts.set(mat.uuid, (matMeshCounts.get(mat.uuid) || 0) + 1)
            if (!matCatSets.has(mat.uuid)) matCatSets.set(mat.uuid, new Set())
            matCatSets.get(mat.uuid).add(isGem ? 'gem' : 'metal')
        })

        for (const item of entries) {
            let { obj, mat, isGem, override } = item
            const matIsShared = (matMeshCounts.get(mat.uuid) || 0) > 1
            const matCrossCategory = (matCatSets.get(mat.uuid)?.size || 0) > 1

            if (isGem) {
                if (!wantGems) continue
                const hasExplicitGemSelection = Boolean(gemGrpSet || selGem)
                const isTarget = gemGrpSet ? gemGrpSet.has(obj.uuid) : (!selGem || selGem === obj.uuid)
                const hasOverride = override?.type === 'gem'
                if (!hasOverride && !(allowGemOptics && isTarget)) continue

                // Isolate shared material per mesh if targeted individually/group/override or cross-category shared
                if (matCrossCategory || (matIsShared && (hasOverride || hasExplicitGemSelection))) {
                    const prevUuid = mat.uuid
                    mat = cloneUniqueMaterial(obj, mat)
                    matMeshCounts.set(prevUuid, Math.max(0, (matMeshCounts.get(prevUuid) || 1) - 1))
                }

                const resolvedColor = hasOverride
                    ? (override.gemColor ?? null)
                    : (allowGemColor && updateGemColor && isTarget ? (gCol || gPres?.color || '#fcfcfc') : null)
                const mergedOptical = hasOverride && override.optical ? override.optical : adv

                if (mat.isDiamondMaterial) {
                    pipeline.applyDiamondOptics(mat, mergedOptical, resolvedColor, sceneEnvInt)
                    pipeline.applyGemInclusions(viewer, mat, {
                        enabled: Boolean(mergedOptical?.inclusionsEnabled),
                        inclusionScale: mergedOptical?.inclusionScale,
                        bumpScale: mergedOptical?.inclusionBumpScale,
                        surfaceRoughness: mergedOptical?.inclusionRoughness,
                        blurRadius: mergedOptical?.inclusionBlur,
                        surfaceScale: mergedOptical?.inclusionSurfaceScale,
                        normalScale: mergedOptical?.inclusionNormalScale,
                    })
                }
            } else {
                if (!wantMetals) continue
                const isTarget = !selMet || selMet === obj.uuid
                const hasOverride = override?.type === 'metal'
                if (!hasOverride && !(allowMetal && isTarget)) continue

                if (matCrossCategory || (matIsShared && (hasOverride || Boolean(selMet)))) {
                    const prevUuid = mat.uuid
                    mat = cloneUniqueMaterial(obj, mat)
                    matMeshCounts.set(prevUuid, Math.max(0, (matMeshCounts.get(prevUuid) || 1) - 1))
                }

                const targetColor = hasOverride ? (override.metalColor ?? mCol ?? '#d4af37') : (mCol ?? '#d4af37')
                const om = (hasOverride ? override.metalControls : null) || {}
                const mergedMetal = {
                    metalness: om.metalness ?? mCtrl?.metalness ?? mFin?.metalness ?? 1.0,
                    roughness: om.roughness ?? mCtrl?.roughness ?? mFin?.roughness ?? 0.0,
                    clearcoat: om.clearcoat ?? mCtrl?.clearcoat ?? mFin?.clearcoat ?? 0.0,
                    clearcoatRoughness: om.clearcoatRoughness ?? mCtrl?.clearcoatRoughness ?? mFin?.clearcoatRoughness ?? 0.08,
                    ior: om.ior ?? mCtrl?.ior ?? 1.5,
                    reflectivity: om.reflectivity ?? mCtrl?.reflectivity ?? 0.5,
                    envIntensity: om.envIntensity ?? mCtrl?.envIntensity ?? mFin?.envIntensity ?? sceneEnvInt,
                    anisotropyEnabled: Boolean(om.anisotropyEnabled ?? mCtrl?.anisotropyEnabled),
                    anisotropyFactor: om.anisotropyFactor ?? mCtrl?.anisotropyFactor ?? 0.6,
                    anisotropyNoise: om.anisotropyNoise ?? mCtrl?.anisotropyNoise ?? 0.15,
                    anisotropyDirection: om.anisotropyDirection ?? mCtrl?.anisotropyDirection ?? 0.0,
                    thinFilmEnabled: Boolean(om.thinFilmEnabled ?? mCtrl?.thinFilmEnabled),
                    thinFilmFactor: om.thinFilmFactor ?? mCtrl?.thinFilmFactor ?? 0.3,
                    clearcoatTintEnabled: Boolean(om.clearcoatTintEnabled ?? mCtrl?.clearcoatTintEnabled),
                    clearcoatTintColor: om.clearcoatTintColor ?? mCtrl?.clearcoatTintColor ?? '#ffffff',
                    clearcoatTintThickness: om.clearcoatTintThickness ?? mCtrl?.clearcoatTintThickness ?? 0.15,
                    clearcoatTintIor: om.clearcoatTintIor ?? mCtrl?.clearcoatTintIor ?? 1.5,
                }
                pipeline.applyMetalOptics(viewer, mat, {
                    colorHex: targetColor,
                    metalControls: mergedMetal,
                    envIntensity: sceneEnvInt,
                })
            }
        }

        viewer.setDirty?.()
    }, [])

    /**
     * Apply studio post-processing and ground shadow/reflection plugins.
     */
    const applyPostAndGround = useCallback((viewer) => {
        if (!viewer) return
        const { pp: p, lighting: lgt, scenePreset: sp, bgColor: bg, backdropConfig: bc, qualityTier: qTier } = propsRef.current

        updateTonemap(viewer, {
            enabled: p?.tonemap ?? true,
            exposure: p?.exposure ?? sp?.exposure ?? 1.0,
            saturation: p?.saturation ?? 1.0,
            contrast: p?.contrast ?? 1.0,
            toneMapping: p?.toneMapping ?? 'aces',
            tonemapBackground: p?.tonemapBackground ?? false,
        })

        updateBloom(viewer, {
            enabled: p?.bloom ?? true,
            intensity: p?.bloomIntensity ?? sp?.bloomIntensity ?? 0.2,
            threshold: p?.bloomThreshold ?? 2.0,
            softThreshold: p?.bloomSoftThreshold ?? 0.5,
            radius: p?.bloomRadius ?? 0.6,
            power: p?.bloomPower ?? 1.0,
            iterations: p?.bloomIterations ?? 4,
            qualityTier: qTier,
        })

        updateDepthOfField(viewer, {
            enabled: Boolean(p?.dof ?? false),
        })

        updateSSAO(viewer, {
            enabled: p?.ssao ?? true,
            intensity: p?.ssaoIntensity ?? 0.25,
            radius: p?.ssaoRadius ?? 1.0,
            useSmallScaleAO: p?.ssaoCavity ?? false,
            qualityTier: qTier,
        })

        updateSSR(viewer, {
            enabled: p?.ssr ?? true,
            intensity: p?.ssrIntensity ?? 1.0,
            power: p?.ssrPower ?? 1.1,
            tolerance: p?.ssrTolerance ?? 0.5,
            qualityTier: qTier,
        })

        updateSSBevel(viewer, {
            enabled: p?.ssBevel ?? false,
            radius: p?.ssBevelRadius ?? 2.0,
        })

        updateSSContactShadows(viewer, {
            enabled: p?.sscs ?? false,
            intensity: p?.sscsIntensity ?? 1.0,
            radius: p?.sscsRadius ?? 0.015,
        })

        updateTemporalAA(viewer, p?.taa ?? false)
        updateProgressive(viewer, {
            enabled: p?.progressive ?? true,
            maxFrameCount: p?.progressiveFrames ?? 36,
            qualityTier: qTier,
        })

        const wantGround = p?.groundEnabled ?? (sp?.shadows !== false)
        updateGround(viewer, {
            enabled: wantGround,
            bakedShadows: p?.bakedShadows ?? (sp?.shadows !== false),
            groundReflection: p?.groundReflection ?? Boolean(sp?.reflection),
            physicalReflections: p?.physicalReflections ?? Boolean(sp?.reflection),
            groundBlendMode: p?.groundBlendMode ?? 'infinity',
            autoFrustumSize: p?.autoFrustumSize ?? false,
            autoBakeShadows: p?.autoBakeShadows ?? true,
            size: p?.groundSize ?? 26,
            yOffset: p?.groundYOffset ?? 0.018,
            color: p?.groundColor ?? sp?.groundColor ?? bg ?? '#ffffff',
            roughness: p?.groundRoughness ?? 0.75,
            metalness: p?.groundMetalness ?? 0.5,
            opacity: p?.groundOpacity ?? 1.0,
            transparent: p?.groundTransparent ?? true,
            groundMapMode: p?.groundMapMode ?? 'alphaMap',
            smoothShadow: p?.smoothShadow ?? false,
            shadowSpread: p?.shadowSpread ?? 0.30,
            shadowFocus: p?.shadowFocus ?? 0.64,
            shadowAngle: p?.shadowAngle,
            shadowDirection: p?.shadowDirection,
            shadowFrustumSize: p?.shadowFrustumSize ?? 22,
            shadowIntensity: p?.shadowIntensity ?? 0.62,
            tonemapGround: true,
            limitCameraAboveGround: false,
            softContactShadow: Boolean(p?.softContactShadow),
            stageColor: bg || sp?.bgColor || '#ffffff',
            floorMatte: Boolean(bc?.matteEnabled) && (bc?.matteScope === 'floor' || bc?.matteScope === 'both')
                ? Number(bc?.matteStrength ?? 0.85)
                : 0,
            stageTint: bc?.outerColor || bc?.bgColor || bg || '#111827',
        })

        if (viewer.scene) {
            viewer.scene.fixedEnvMapDirection = true
            viewer.scene.environmentIntensity = lgt?.envIntensity ?? sp?.envIntensity ?? 1.0
            if (viewer.scene.environmentRotation?.set) {
                viewer.scene.environmentRotation.set(0, Number(lgt?.envRotation ?? 0), 0)
            }
        }

        const dp = viewer.getPluginByType?.('Diamond')
        if (dp && lgt?.gemEnvRotation !== undefined) {
            dp.envMapRotation = Number(lgt.gemEnvRotation)
        }

        if (lgt?.cameraFov !== undefined) {
            updateCameraFov(viewer, lgt.cameraFov)
        }
        selectionRef.current?.syncOptions(viewer, propsRef.current.pickingOpts)
    }, [])

    /**
     * Load metal/scene HDR environment map without overriding a dedicated diamond HDRI.
     */
    const loadEnvironment = useCallback(async (viewer, path, isCancelled = () => !mountedRef.current, forceReload = false) => {
        if (!viewer || !path || isCancelled()) return
        if (!forceReload && currentEnvRef.current === path) return
        currentEnvRef.current = path

        try {
            await viewer.setEnvironmentMap(path, { setBackground: false })
            if (isCancelled()) return

            const dp = viewer.getPluginByType?.('Diamond')
            if (dp && !propsRef.current.gemEnvPath) {
                dp.forceSceneEnvMap = true
                dp.refreshEnvMaps?.()
            }
            viewer.setDirty?.()
        } catch (err) {
            console.error('[AurumStudio] Failed to load environment:', path, err)
            if (currentEnvRef.current === path) currentEnvRef.current = null
        }
    }, [])

    /**
     * Load dedicated high-contrast HDRI into `DiamondPlugin.envMap` (`GemEnvironment`)
     * independently of `scene.environment`, matching multi-env studio scenes.
     */
    const loadGemEnvironment = useCallback(async (viewer, path, isCancelled = () => !mountedRef.current, forceReload = false) => {
        if (!viewer || isCancelled()) return
        const normalized = path || ''
        if (!forceReload && currentGemEnvRef.current === normalized) return
        currentGemEnvRef.current = normalized

        const dp = viewer.getPluginByType?.('Diamond')
        if (!dp) return

        try {
            if (!normalized) {
                dp.envMap = null
                dp.forceSceneEnvMap = true
                dp.refreshEnvMaps?.()
                viewer.setDirty?.()
                return
            }

            const tex = await viewer.assetManager?.importer?.importSingle?.(normalized)
            if (isCancelled() || currentGemEnvRef.current !== normalized) return

            if (tex) {
                dp.envMap = tex
                dp.forceSceneEnvMap = false
                if (propsRef.current.lighting?.gemEnvRotation !== undefined) {
                    dp.envMapRotation = Number(propsRef.current.lighting.gemEnvRotation)
                }
                dp.refreshEnvMaps?.()
                viewer.setDirty?.()
            }
        } catch (err) {
            console.error('[AurumStudio] Failed to load diamond HDRI:', normalized, err)
            if (currentGemEnvRef.current === normalized) currentGemEnvRef.current = null
        }
    }, [])

    /**
     * Load GLB/GLTF model and preserve authored materials/configurators while syncing local HDRIs.
     */
    const loadModel = useCallback(async (viewer, pathOrAsset, isCancelled = () => !mountedRef.current, customDropOpts = null) => {
        if (!viewer || !pathOrAsset || isCancelled()) return
        const isFileAsset = typeof pathOrAsset === 'object' && pathOrAsset.file
        const modelKey = isFileAsset ? `local:${pathOrAsset.path}:${pathOrAsset.file.size}` : pathOrAsset
        if (currentModelRef.current === modelKey) return
        currentModelRef.current = modelKey

        const {
            onLoadProgress: onProg,
            onSceneMeshesDiscovered: onDisc,
            onConfiguratorsDiscovered: onCfg,
            onHierarchyUpdated: onHier,
            onConfigurableMaterialsDetected: onDetectConf,
            dropOptions: defaultDrop,
        } = propsRef.current
        const dOpts = customDropOpts || defaultDrop || { autoCenter: true, autoScale: true, autoScaleRadius: 2.0 }
        const label = (isFileAsset ? pathOrAsset.path : pathOrAsset).split('/').pop()
        onProg?.({ progress: 5, file: label, isReady: false })

        try {
            transformCtrlRef.current?.attach?.(null, false)
            selectionRef.current.clearSelection()
            viewer.scene.disposeSceneModels?.()

            const loadOpts = {
                autoCenter: dOpts.autoCenter !== false,
                autoScale: dOpts.autoScale !== false,
                autoScaleRadius: Number(dOpts.autoScaleRadius) || 2.0,
            }
            if (isFileAsset && viewer.assetManager?.addAssetSingle) {
                await viewer.assetManager.addAssetSingle(pathOrAsset, loadOpts)
            } else {
                await viewer.load(pathOrAsset, loadOpts)
            }

            if (isCancelled()) return

            const preExistingDiamonds = ensureGemMaterials(viewer)

            selectionRef.current.prepareSceneForPicking(viewer, propsRef.current.pickingOpts)
            const discovered = selectionRef.current.discoverSceneMeshes(viewer.scene)
            onDisc?.(discovered)

            const cfgs = extractModelConfigurators(viewer)
            onCfg?.(cfgs)

            onHier?.(buildSceneHierarchy(viewer))

            if ((cfgs.materialVariations?.length || 0) === 0) {
                const matCount = countConfigurableSceneMaterials(viewer)
                onDetectConf?.(matCount)
            } else {
                onDetectConf?.(0)
            }

            // Snapshot current props and reset edit flags so authored GLB materials stay authentic on load
            scrollBoundsRef.current = null
            const p = propsRef.current
            hasAuthoredMaterialsRef.current = preExistingDiamonds > 0 || (cfgs.materialVariations?.length || 0) > 0 || (cfgs.switchVariations?.length || 0) > 0
            userTouchedRef.current = { gemColor: false, gemOptics: false, metal: false }
            prevPropSigsRef.current = computeMaterialPropSigs(p)

            if (!hasAuthoredMaterialsRef.current) {
                applyAllMaterials(viewer, { forceAll: true, category: 'both' })
            }

            // Override embedded GLB background (e.g. baked backdrop tints), DoF, and HDRIs
            if (!tryonRef.current.active) {
                updateSceneBackdrop(viewer, p.backdropConfig || { bgColor: p.bgColor || '#ffffff', bgType: 'solid' })
            }
            viewer.scene.fixedEnvMapDirection = true

            if (p.envPath) {
                await loadEnvironment(viewer, p.envPath, isCancelled, true)
            }
            if (p.gemEnvPath !== undefined) {
                await loadGemEnvironment(viewer, p.gemEnvPath, isCancelled, true)
            }

            applyPostAndGround(viewer)
            viewer.renderer?.refreshPipeline?.()
            updateCameraFov(viewer, p.lighting?.cameraFov ?? 25)

            // Fit camera smoothly from upright hero view after macro FOV and bounds settle
            await resetCameraView(viewer, 450, p.heroPosition)
            enforceCameraNearFar(viewer)
            applyGpuOptimizations(viewer, p.pp?.progressiveFrames ?? 36, p.qualityTier)
            refreshHotspots(viewer)
            viewer.getPluginByType?.('Ground')?.bakeShadows?.()
            if (p.embedMode) {
                viewer.setDirty?.()
                viewer.renderer?.render?.()
            }
        } catch (err) {
            console.error('[AurumStudio] Failed to load model:', modelKey, err)
            if (currentModelRef.current === modelKey) currentModelRef.current = null
        } finally {
            if (!isCancelled()) {
                onProg?.({ progress: 100, file: '', isReady: true })
            }
        }
    }, [ensureGemMaterials, applyAllMaterials, applyPostAndGround, loadEnvironment, loadGemEnvironment, refreshHotspots])

    // ─── 1. Initialize CoreViewerApp once on mount ───────────────────────────────────────
    useEffect(() => {
        const canvas = canvasRef.current
        if (!canvas) return

        mountedRef.current = true
        let cancelled = false
        let viewer = null
        let importer = null

        const onStart = (e) => propsRef.current.onLoadProgress?.({
            progress: 10,
            file: (e?.url || '').split('/').pop(),
            isReady: false,
        })
        const onProgress = (e) => {
            const pct = e?.total > 0 ? Math.min(95, Math.round((e.loaded / e.total) * 95)) : 50
            propsRef.current.onLoadProgress?.({
                progress: pct,
                file: (e?.url || '').split('/').pop(),
                loaded: e?.loaded,
                total: e?.total,
                isReady: false,
            })
        }
        const onLoad = () => {
            if (!currentModelRef.current) return
            propsRef.current.onLoadProgress?.({
                progress: 100,
                file: '',
                isReady: true,
            })
        }
        const onError = () => propsRef.current.onLoadProgress?.({
            progress: 100,
            file: 'Error loading asset',
            isReady: true,
        })

        ;(async () => {
            try {
                configureLocalDecoders()

                viewer = new CoreViewerApp({
                    canvas,
                    isAntialiased: true,
                    useRgbm: true,
                })

                await viewer.initialize({
                    caching: true,
                    ground: true,
                    bloom: true,
                    depthTonemap: true,
                    enableDrop: false,
                    importPopup: false,
                    interactionPrompt: false,
                    debug: false,
                })

                if (cancelled) {
                    viewer.dispose()
                    viewer = null
                    return
                }

                // Disable FrameFade crossfades so interactive zoom, stage changes, and quality resizes never freeze stale tDiffuse2 frames behind OutlinePlugin
                const frameFade = viewer.getPluginByType?.('FrameFade')
                if (frameFade) {
                    frameFade.isEditor = true
                    frameFade.fadeOnActiveCameraChange = false
                    frameFade.fadeOnMaterialUpdate = false
                    frameFade.fadeOnSceneUpdate = false
                    frameFade.enabled = false
                    frameFade.stopTransition?.()
                    frameFade.disable?.('aurum-editor')
                }

                // Register interaction, export & jewelry plugins in dependency order
                await viewer.getOrAddPlugin(PickingPlugin)
                await viewer.getOrAddPlugin(OutlinePlugin)
                await viewer.getOrAddPlugin(GemRefractionPlugin)
                await viewer.getOrAddPlugin(FileTransferPlugin)
                await viewer.getOrAddPlugin(CanvasSnipperPlugin)
                await viewer.getOrAddPlugin(RainbowDiamondPlugin)
                if (MaterialConfiguratorPlugin) await viewer.getOrAddPlugin(MaterialConfiguratorPlugin)
                if (SwitchNodePlugin) await viewer.getOrAddPlugin(SwitchNodePlugin)
                if (GLTFAnimationPlugin) await viewer.getOrAddPlugin(GLTFAnimationPlugin)
                if (Rhino3dmLoadPlugin) await viewer.getOrAddPlugin(Rhino3dmLoadPlugin)
                if (AssetExporterPlugin) await viewer.getOrAddPlugin(AssetExporterPlugin)
                if (CanvasRecorderPlugin) await viewer.getOrAddPlugin(CanvasRecorderPlugin)
                if (SimpleTextPlugin) await viewer.getOrAddPlugin(SimpleTextPlugin)

                // CRITICAL: Rebuild composer pipeline after adding OutlinePlugin & GemRefractionPlugin
                // so the `outline` & `gemRefractionBuffer` passes register and clear their render targets
                viewer.renderer?.refreshPipeline?.()
                if (viewer.scene) {
                    viewer.scene.fixedEnvMapDirection = true
                    viewer.scene.addEventListener?.('activeCameraChange', () => enforceCameraNearFar(viewer))
                }
                enforceCameraNearFar(viewer)

                if (cancelled) {
                    viewer.dispose()
                    viewer = null
                    return
                }

            const dp = viewer.getPluginByType?.('Diamond')
            if (dp) {
                dp.forceSceneEnvMap = !propsRef.current.gemEnvPath
            }

            applyGpuOptimizations(viewer, propsRef.current.pp?.progressiveFrames ?? 36, propsRef.current.qualityTier)

            // Studio accent lights default to 0 (engine uses pure HDRI IBL + Ground ShadowBaker)
            const keyInt = propsRef.current.lighting?.keyIntensity ?? 0
            const keyLight = new DirectionalLight('#ffffff', keyInt)
            keyLight.position.set(3.5, 6.0, 4.0)
            keyLight.castShadow = false
            keyLight.visible = keyInt > 0.001
            keyLightRef.current = keyLight

            const fillInt = propsRef.current.lighting?.fillIntensity ?? 0
            const fillLight = new DirectionalLight('#e8f0ff', fillInt)
            fillLight.position.set(-4.0, 2.5, -3.5)
            fillLight.visible = fillInt > 0.001
            fillLightRef.current = fillLight

            const ambInt = propsRef.current.lighting?.ambientIntensity ?? 0
            const ambientLight = new AmbientLight('#ffffff', ambInt)
            ambientLight.visible = ambInt > 0.001
            ambientLightRef.current = ambientLight

            viewer.scene.add(keyLight)
            viewer.scene.add(fillLight)
            viewer.scene.add(ambientLight)

            // Wire SelectionManager to PickingPlugin & OutlinePlugin
            selectionRef.current.attachPlugins(viewer, (mesh) => {
                if (!mesh) {
                    transformCtrlRef.current?.attach?.(null, false)
                    propsRef.current.onMeshSelected?.(null)
                    return
                }
                const cat = selectionRef.current.getMeshCategory(mesh)
                const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
                if (transformCtrlRef.current?.controls?.enabled) {
                    transformCtrlRef.current.attach(mesh, true)
                }
                propsRef.current.onMeshSelected?.({
                    uuid: mesh.uuid,
                    name: mesh.name || 'Unnamed Part',
                    category: cat,
                    isDiamondMaterial: Boolean(mat?.isDiamondMaterial),
                    materialName: mat?.name || '',
                    matUuid: mat?.uuid || '',
                    visible: mesh.visible !== false,
                    castShadow: Boolean(mesh.castShadow),
                    receiveShadow: Boolean(mesh.receiveShadow),
                    frustumCulled: mesh.frustumCulled !== false,
                    renderOrder: mesh.renderOrder || 0,
                    position: mesh.position ? [mesh.position.x, mesh.position.y, mesh.position.z] : [0, 0, 0],
                    rotation: mesh.rotation ? [mesh.rotation.x, mesh.rotation.y, mesh.rotation.z] : [0, 0, 0],
                    scale: mesh.scale ? [mesh.scale.x, mesh.scale.y, mesh.scale.z] : [1, 1, 1],
                    parentUuid: mesh.parent?.uuid || null,
                })
            }, propsRef.current.pickingOpts)

            transformCtrlRef.current = setupTransformControls(viewer, (obj) => {
                projectHotspotsNow(viewer, true)
                propsRef.current.onTransformUpdated?.({
                    uuid: obj.uuid,
                    position: [obj.position.x, obj.position.y, obj.position.z],
                    rotation: [obj.rotation.x, obj.rotation.y, obj.rotation.z],
                    scale: [obj.scale.x, obj.scale.y, obj.scale.z],
                })
            })

            viewer.addEventListener?.('postFrame', () => projectHotspotsNow(viewer))

            // Wire real AssetImporter load progress for React LoadingScreen
            importer = viewer.assetManager?.importer
            if (importer) {
                importer.addEventListener('onStart', onStart)
                importer.addEventListener('onProgress', onProgress)
                importer.addEventListener('onLoad', onLoad)
                importer.addEventListener('onError', onError)
            }

            // Configure OrbitControls3 via activeCamera.getControls() (not nonexistent viewer.controls!)
            const controls = viewer.scene.activeCamera?.getControls?.()
            if (controls) {
                controls.enableDamping = true
                controls.dampingFactor = 0.08
                if (propsRef.current.embedMode && 'enableZoom' in controls) controls.enableZoom = false
                controls.autoRotate = Boolean(propsRef.current.autoRotate)
                controls.autoRotateSpeed = 1.6
                let dragSettleTimer = null
                let isInteracting = false
                controls.addEventListener?.('start', () => {
                    clearTimeout(dragSettleTimer)
                    if (!isInteracting) {
                        isInteracting = true
                        // Never mutate displayCanvasScaling, toggle SSAO/SSR passes, or freeze ShadowBaker on orbit:
                        // resizing targets causes black flashes/blur and freezing ShadowBaker locks shadows at jagged frame 1.
                        const taaPlugin = viewer?.getPluginByType?.('TAA')
                        if (taaPlugin?.enabled) taaPlugin.enabled = false
                    }
                })
                controls.addEventListener?.('end', () => {
                    clearTimeout(dragSettleTimer)
                    dragSettleTimer = setTimeout(() => {
                        if (!mountedRef.current || !viewer) return
                        isInteracting = false
                        const p = propsRef.current.pp || {}
                        if (p.taa) {
                            const taaPlugin = viewer.getPluginByType?.('TAA')
                            if (taaPlugin && !taaPlugin.enabled) {
                                taaPlugin.enabled = true
                                taaPlugin.setDirty?.()
                            }
                        }
                        enforceCameraNearFar(viewer)
                        viewer.setDirty?.()
                    }, 120)
                })
            }

            // Set initial background color or vignette texture
            updateSceneBackdrop(viewer, propsRef.current.backdropConfig || { bgColor: propsRef.current.bgColor || '#ffffff', bgType: 'solid' })

            viewerRef.current = viewer
            if (import.meta.env?.DEV && typeof window !== 'undefined' && !propsRef.current.embedMode) {
                window.__aurumDevViewer = viewer
            }

            // Expose clean engine API to App.jsx
            propsRef.current.onViewerReady?.({
                viewer,
                animateCameraView: (preset, durationMs) => animateToCameraPreset(viewer, preset, durationMs),
                resetCamera: (durationMs) => resetCameraView(viewer, durationMs, propsRef.current.heroPosition),
                fitScene: (durationMs = 550) => viewer.fitToView?.(viewer.scene.modelRoot, 1.5, durationMs),
                setScrollOrbitPose: ({ azimuth = 0.42, polar = 1.05, distScale = 1.48, shiftX = 0, shiftY = 0 } = {}) => {
                    const cam = viewer.scene?.activeCamera
                    if (!cam || !viewer.scene?.modelRoot) return
                    if (!scrollBoundsRef.current) {
                        const bounds = viewer.scene.getModelBounds?.(false, true)
                        const center = bounds ? bounds.getCenter(new Vector3()) : new Vector3(0, 0, 0)
                        const size = bounds ? bounds.getSize(new Vector3()) : new Vector3(2, 2, 2)
                        const maxDim = Math.max(size.x, size.y, size.z, 0.5)
                        scrollBoundsRef.current = { center, maxDim }
                    }
                    const { center, maxDim } = scrollBoundsRef.current
                    const fovRad = ((cam.cameraObject?.fov ?? 24) * Math.PI) / 180
                    const cw = viewer.canvas?.clientWidth || 1280
                    const ch = viewer.canvas?.clientHeight || 800
                    const aspect = cw / Math.max(1, ch)
                    const aspectMult = aspect < 0.9 ? Math.min(1.55, 1.02 / Math.max(0.62, aspect)) : 1.0
                    const fitDist = (maxDim * 0.5 / Math.tan(fovRad * 0.5)) * distScale * aspectMult
                    const clampedPolar = Math.max(0.16, Math.min(Math.PI * 0.48, polar))
                    const sinP = Math.sin(clampedPolar)
                    const rightX = Math.cos(azimuth)
                    const rightZ = -Math.sin(azimuth)
                    const tx = center.x - rightX * shiftX * maxDim
                    const ty = center.y + shiftY * maxDim
                    const tz = center.z - rightZ * shiftX * maxDim
                    cam.position.set(
                        tx + fitDist * sinP * Math.sin(azimuth),
                        ty + fitDist * Math.cos(clampedPolar),
                        tz + fitDist * sinP * Math.cos(azimuth)
                    )
                    cam.target.set(tx, ty, tz)
                    cam.positionUpdated?.(false)
                    cam.targetUpdated?.(false)
                    cam.setDirty?.({ changeSource: 'scroll-orbit' })
                    const ctrl = cam.getControls?.()
                    if (ctrl?.update) ctrl.update()
                    viewer.scene?.setDirty?.({ sceneUpdate: false })
                    viewer.setDirty?.()
                    projectHotspotsNow(viewer, false)
                },
                focusCameraView: (camView, durationMs = 700) => viewer.getPluginByType?.('CameraViews')?.animateToView(camView, durationMs),
                focusMesh: (uuid) => focusMeshById(viewer, uuid),
                exportSnapshot: (opts) => exportSnapshot(viewer, opts),
                exportGlb: (opts) => exportSceneGlb(viewer, opts),
                record360: (opts) => record360Turntable(viewer, opts),
                exportVjson: () => viewer.assetManager?.exportViewerConfig?.(false),
                importVjson: async (json) => {
                    if (!viewer.assetManager?.importViewerConfig || !json) return false
                    await viewer.assetManager.importViewerConfig(json)
                    viewer.setDirty?.()
                    return true
                },
                importLocalFile: async (file, customDropOpts) => {
                    if (!file) return false
                    const ext = (file.name.split('.').pop() || '').toLowerCase()
                    if (['glb', 'gltf', '3dm', 'obj', 'fbx'].includes(ext)) {
                        await loadModel(viewer, { path: file.name, file }, () => !mountedRef.current, customDropOpts)
                        return 'model'
                    }
                    if (['hdr', 'exr'].includes(ext)) {
                        const url = URL.createObjectURL(file)
                        await loadEnvironment(viewer, url, () => !mountedRef.current, true)
                        return 'env'
                    }
                    if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
                        const { texture } = await loadImageFileAsTexture(file)
                        updateSceneBackdrop(viewer, { bgType: 'texture', customTexture: texture, bgColor: '#ffffff' })
                        return 'bg'
                    }
                    if (['json', 'vjson'].includes(ext)) {
                        const text = await file.text()
                        const json = JSON.parse(text)
                        await viewer.assetManager?.importViewerConfig?.(json)
                        viewer.setDirty?.()
                        return 'vjson'
                    }
                    return false
                },
                loadCustomGemEnvFile: async (file) => {
                    const url = URL.createObjectURL(file)
                    await loadGemEnvironment(viewer, url, () => !mountedRef.current, true)
                    return true
                },
                bakeGroundShadows: () => viewer.getPluginByType?.('Ground')?.bakeShadows?.(),
                applyRainbow: (opts) => applyRainbowDiamonds(viewer, opts),
                createDefaultConfigurator: async () => {
                    const cfgs = await createDefaultMaterialConfigurator(viewer)
                    if (cfgs) propsRef.current.onConfiguratorsDiscovered?.(cfgs)
                    return cfgs
                },
                applyMaterialVariation: (variation, matUuid) => {
                    const mc = viewer.getPluginByType?.('MaterialConfiguratorPlugin')
                    if (!mc) return false
                    const ok = mc.applyVariation(variation, matUuid)
                    hasAuthoredMaterialsRef.current = true
                    userTouchedRef.current = { gemColor: false, gemOptics: false, metal: false }
                    propsRef.current.onConfiguratorsDiscovered?.(extractModelConfigurators(viewer))
                    viewer.setDirty?.()
                    return ok
                },
                selectSwitchNode: (variation, nodeId) => {
                    const sn = viewer.getPluginByType?.('SwitchNodePlugin')
                    if (!sn) return false
                    sn.selectNode(variation, nodeId, true)
                    propsRef.current.onConfiguratorsDiscovered?.(extractModelConfigurators(viewer))
                    propsRef.current.onHierarchyUpdated?.(buildSceneHierarchy(viewer))
                    return true
                },
                selectMeshById: (uuid) => {
                    if (!uuid) {
                        selectionRef.current.clearSelection()
                        transformCtrlRef.current?.attach?.(null, false)
                        return
                    }
                    const target = findObjectByUuid(viewer, uuid)
                    selectionRef.current.selectMesh(target)
                },
                selectMeshesByIds: (uuids = []) => {
                    const objs = (uuids || []).map((id) => findObjectByUuid(viewer, id)).filter(Boolean)
                    selectionRef.current.selectMeshes(objs, false)
                },
                selectParent: (uuid) => {
                    const obj = findObjectByUuid(viewer, uuid)
                    if (!obj?.parent || obj.parent === viewer.scene.modelRoot) return null
                    selectionRef.current.selectMesh(obj.parent)
                    return obj.parent.uuid
                },
                reclassifyMesh: (uuid, category) => {
                    if (!uuid) return
                    selectionRef.current.setMeshCategory(uuid, category)
                    if (category === 'gem') {
                        ensureGemMaterials(viewer)
                    }
                    const discovered = selectionRef.current.discoverSceneMeshes(viewer.scene)
                    propsRef.current.onSceneMeshesDiscovered?.(discovered)
                    propsRef.current.onHierarchyUpdated?.(buildSceneHierarchy(viewer))
                    refreshHotspots(viewer)
                    applyAllMaterials(viewer, { forceAll: true, category: 'both' })
                },
                refreshHotspots: () => refreshHotspots(viewer),
                updateNodeProps: (uuid, patch) => {
                    const obj = updateNodeProperties(viewer, uuid, patch)
                    propsRef.current.onHierarchyUpdated?.(buildSceneHierarchy(viewer))
                    return Boolean(obj)
                },
                removeSelectedNode: (uuid) => {
                    const obj = findObjectByUuid(viewer, uuid)
                    if (!obj) return false
                    obj.visible = false
                    selectionRef.current.clearSelection()
                    transformCtrlRef.current?.attach?.(null, false)
                    propsRef.current.onSceneMeshesDiscovered?.(selectionRef.current.discoverSceneMeshes(viewer.scene))
                    propsRef.current.onHierarchyUpdated?.(buildSceneHierarchy(viewer))
                    viewer.setDirty?.()
                    return true
                },
                autoScaleNode: (uuid, radius) => {
                    const ok = autoScaleObjectToRadius(viewer, uuid, radius)
                    propsRef.current.onHierarchyUpdated?.(buildSceneHierarchy(viewer))
                    return ok
                },
                pivotAction: (uuid, action) => applyPivotAction(viewer, uuid, action),
                setPickingOptions: (opts = {}) => {
                    const pick = viewer.getPluginByType?.('Picking')
                    if (!pick) return
                    if (opts.enabled !== undefined) pick.enabled = Boolean(opts.enabled)
                    if (opts.autoFocus !== undefined) pick.autoFocus = Boolean(opts.autoFocus)
                    if (opts.multiSelectEnabled !== undefined) pick.multiSelectEnabled = Boolean(opts.multiSelectEnabled)
                },
                setTransformGizmo: ({ enabled, mode, space, targetUuid }) => {
                    const tc = transformCtrlRef.current
                    if (!tc) return
                    if (mode) tc.setMode(mode)
                    if (space) tc.setSpace(space)
                    if (targetUuid) {
                        const obj = findObjectByUuid(viewer, targetUuid)
                        if (obj) tc.attach(obj, enabled !== false)
                    } else if (enabled !== undefined) {
                        const sel = selectionRef.current.selectedMesh || viewer.scene?.modelRoot?.children?.[0]
                        if (enabled && sel) tc.attach(sel, true)
                        else tc.setEnabled(false)
                    }
                },
                engraveSelected: async (uuid, textOpts) => {
                    const obj = (uuid && findObjectByUuid(viewer, uuid)) || selectionRef.current.discoverSceneMeshes(viewer.scene)?.metals?.[0]?.mesh
                    if (!obj) return false
                    return engraveTextOnMesh(viewer, obj, textOpts)
                },
                addCameraView: async (name) => {
                    const views = await addCurrentCameraView(viewer, name)
                    propsRef.current.onConfiguratorsDiscovered?.({ ...extractModelConfigurators(viewer), cameraViews: views })
                    return views
                },
                deleteCameraView: (v) => {
                    const views = deleteCameraView(viewer, v)
                    propsRef.current.onConfiguratorsDiscovered?.({ ...extractModelConfigurators(viewer), cameraViews: views })
                    return views
                },
                animateAllViews: () => viewer.getPluginByType?.('CameraViews')?.animateAllViews?.(),
                getAnimations: () => getGltfAnimations(viewer),
                controlAnimation: (action, payload) => controlGltfAnimation(viewer, action, payload),
                listPlugins: () => listActivePlugins(viewer),
                togglePlugin: (key, enabled) => togglePluginEnabled(viewer, key, enabled),
                startTryonPhoto: async (customFile = null) => {
                    const root = viewer.scene?.modelRoot?.children?.[0]
                    if (root && !tryonRef.current.savedModelPos) {
                        tryonRef.current.savedModelPos = root.position.clone()
                        tryonRef.current.savedModelRot = root.rotation.clone()
                        tryonRef.current.savedModelScale = root.scale.clone()
                    }
                    tryonRef.current.active = true
                    if (customFile) {
                        const { texture } = await loadImageFileAsTexture(customFile)
                        tryonRef.current.tex?.dispose?.()
                        tryonRef.current.tex = texture
                    } else {
                        tryonRef.current.tex?.dispose?.()
                        tryonRef.current.tex = createHandPlaceholderTexture()
                    }
                    updateSceneBackdrop(viewer, { bgType: 'texture', customTexture: tryonRef.current.tex, bgColor: '#eee9e2' })
                    updateGround(viewer, { enabled: false })
                    await animateToCameraPreset(viewer, { position: [0, 0.35, 3.6], distanceMultiplier: 1.5 }, 350)
                    viewer.setDirty?.()
                    return true
                },
                startTryonWebcam: async () => {
                    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Webcam API unavailable in this browser')
                    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } })
                    const video = document.createElement('video')
                    video.srcObject = stream
                    video.playsInline = true
                    video.muted = true
                    await video.play()
                    const root = viewer.scene?.modelRoot?.children?.[0]
                    if (root && !tryonRef.current.savedModelPos) {
                        tryonRef.current.savedModelPos = root.position.clone()
                        tryonRef.current.savedModelRot = root.rotation.clone()
                        tryonRef.current.savedModelScale = root.scale.clone()
                    }
                    tryonRef.current.active = true
                    tryonRef.current.stream = stream
                    tryonRef.current.videoEl = video
                    tryonRef.current.tex?.dispose?.()
                    tryonRef.current.tex = createVideoTextureFromStream(video)
                    updateSceneBackdrop(viewer, { bgType: 'texture', customTexture: tryonRef.current.tex, bgColor: '#111111' })
                    updateGround(viewer, { enabled: false })
                    viewer.setDirty?.()
                    return true
                },
                updateTryonPlacement: ({ x = -0.18, y = 0.08, scale = 0.38, rotX = 15, rotY = -12, rotZ = 8 } = {}) => {
                    const root = viewer.scene?.modelRoot?.children?.[0]
                    if (!root || !tryonRef.current.savedModelScale) return
                    const baseS = tryonRef.current.savedModelScale
                    root.position.set(Number(x), Number(y), 0)
                    root.rotation.set((Number(rotX) * Math.PI) / 180, (Number(rotY) * Math.PI) / 180, (Number(rotZ) * Math.PI) / 180)
                    root.scale.set(baseS.x * Number(scale), baseS.y * Number(scale), baseS.z * Number(scale))
                    root.updateMatrixWorld?.(true)
                    viewer.setDirty?.()
                },
                stopTryon: () => {
                    if (tryonRef.current.stream) {
                        tryonRef.current.stream.getTracks().forEach((t) => t.stop())
                        tryonRef.current.stream = null
                    }
                    tryonRef.current.videoEl = null
                    tryonRef.current.tex?.dispose?.()
                    tryonRef.current.tex = null
                    tryonRef.current.active = false
                    const root = viewer.scene?.modelRoot?.children?.[0]
                    if (root && tryonRef.current.savedModelPos) {
                        root.position.copy(tryonRef.current.savedModelPos)
                        root.rotation.copy(tryonRef.current.savedModelRot)
                        root.scale.copy(tryonRef.current.savedModelScale)
                        root.updateMatrixWorld?.(true)
                    }
                    tryonRef.current.savedModelPos = null
                    tryonRef.current.savedModelRot = null
                    tryonRef.current.savedModelScale = null
                    const p = propsRef.current
                    updateSceneBackdrop(viewer, p.backdropConfig || { bgColor: p.bgColor || '#ffffff', bgType: 'solid' })
                    applyPostAndGround(viewer)
                    viewer.setDirty?.()
                },
                exportBatchSnapshots: async (viewsList, progressiveFrames = 24, extraOpts = {}) => {
                    const results = []
                    for (const v of viewsList) {
                        await animateToCameraPreset(viewer, v, 280)
                        const fn = `aurum-studio-3d-${v.id || 'view'}-${Date.now()}.png`
                        await exportSnapshot(viewer, { filename: fn, progressiveFrames, mimeType: 'image/png', ...extraOpts })
                        results.push(fn)
                    }
                    return results
                },
            })

                // Initial environment + model load
                const isCancelled = () => cancelled
                if (propsRef.current.envPath) {
                    await loadEnvironment(viewer, propsRef.current.envPath, isCancelled)
                }
                if (propsRef.current.gemEnvPath) {
                    await loadGemEnvironment(viewer, propsRef.current.gemEnvPath, isCancelled)
                }
                if (propsRef.current.modelPath) {
                    await loadModel(viewer, propsRef.current.modelPath, isCancelled)
                }
            } catch (err) {
                console.error('[AurumStudio] Viewer initialization failed:', err)
                if (!cancelled) {
                    propsRef.current.onLoadProgress?.({ progress: 100, file: '', isReady: true })
                }
            }
        })()

        return () => {
            cancelled = true
            mountedRef.current = false
            if (importer) {
                importer.removeEventListener('onStart', onStart)
                importer.removeEventListener('onProgress', onProgress)
                importer.removeEventListener('onLoad', onLoad)
                importer.removeEventListener('onError', onError)
            }
            if (tryonRef.current.stream) {
                tryonRef.current.stream.getTracks().forEach((t) => t.stop())
            }
            transformCtrlRef.current?.dispose?.()
            selectionRef.current.dispose()
            shaderPipelineRef.current.dispose()
            if (viewer) {
                try {
                    viewer.dispose()
                } catch {
                    // Safe teardown when scene contains shared/array materials during HMR
                }
            }
            viewerRef.current = null
            currentModelRef.current = null
            currentEnvRef.current = null
            currentGemEnvRef.current = null
        }
    }, [applyAllMaterials, applyPostAndGround, ensureGemMaterials, loadEnvironment, loadGemEnvironment, loadModel])

    // ─── 2. React to modelPath changes ──────────────────────────────────────────────────
    useEffect(() => {
        if (viewerRef.current && modelPath) {
            loadModel(viewerRef.current, modelPath)
        }
    }, [modelPath, loadModel])

    // ─── 3. React to envPath & gemEnvPath changes ───────────────────────────────────────
    useEffect(() => {
        if (viewerRef.current && envPath) {
            loadEnvironment(viewerRef.current, envPath)
        }
    }, [envPath, loadEnvironment])

    useEffect(() => {
        if (viewerRef.current && gemEnvPath !== undefined) {
            loadGemEnvironment(viewerRef.current, gemEnvPath)
        }
    }, [gemEnvPath, loadGemEnvironment])

    // ─── 4. React to background & autoRotate changes ────────────────────────────────────
    useEffect(() => {
        const viewer = viewerRef.current
        if (!viewer) return
        if (!tryonRef.current.active) {
            updateSceneBackdrop(viewer, backdropConfig || { bgColor: bgColor || '#ffffff', bgType: 'solid' })
        }
        const controls = viewer.scene?.activeCamera?.getControls?.()
        if (controls) {
            controls.autoRotate = Boolean(autoRotate)
            controls.autoRotateSpeed = 1.6
        }
        viewer.setDirty?.()
    }, [bgColor, backdropConfig, autoRotate])

    // ─── 5. React to light rig intensity / color changes ────────────────────────────────
    useEffect(() => {
        const viewer = viewerRef.current
        if (!viewer) return
        if (keyLightRef.current) {
            const k = lighting?.keyIntensity ?? 0
            keyLightRef.current.intensity = k
            keyLightRef.current.visible = k > 0.001
            if (lighting?.keyColor) keyLightRef.current.color.set(lighting.keyColor)
        }
        if (fillLightRef.current) {
            const f = lighting?.fillIntensity ?? 0
            fillLightRef.current.intensity = f
            fillLightRef.current.visible = f > 0.001
        }
        if (ambientLightRef.current) {
            const a = lighting?.ambientIntensity ?? 0
            ambientLightRef.current.intensity = a
            ambientLightRef.current.visible = a > 0.001
        }
        viewer.setDirty?.()
    }, [lighting])

    // ─── 6. React to material / optical changes (strictly isolated by category) ──────────
    useEffect(() => {
        const nextSigs = computeMaterialPropSigs({
            gemColor,
            gemPreset,
            advanced,
            metalColor,
            metalFinish,
            metalControls,
            meshConfig,
        })

        const prev = prevPropSigsRef.current
        if (prev.gemColor === null) {
            prevPropSigsRef.current = nextSigs
            return
        }

        const gemColorChanged = nextSigs.gemColor !== prev.gemColor
        const gemOpticsChanged = nextSigs.gemOptics !== prev.gemOptics
        const metalChanged = nextSigs.metal !== prev.metal

        if (gemColorChanged) userTouchedRef.current.gemColor = true
        if (gemOpticsChanged) userTouchedRef.current.gemOptics = true
        if (metalChanged) userTouchedRef.current.metal = true

        prevPropSigsRef.current = nextSigs

        const gemDirty = gemColorChanged || gemOpticsChanged
        if ((gemDirty || metalChanged) && viewerRef.current) {
            const category = (gemDirty && metalChanged) ? 'both' : (gemDirty ? 'gem' : 'metal')
            applyAllMaterials(viewerRef.current, { category, updateGemColor: gemColorChanged })
        }
    }, [
        applyAllMaterials,
        metalColor,
        metalFinish,
        metalControls,
        gemColor,
        gemPreset,
        selectedGemId,
        selectedGemGroup,
        selectedMetalId,
        meshConfig,
        advanced,
        lighting,
    ])

    // ─── 7. React to post-processing & ground studio changes ────────────────────────────
    useEffect(() => {
        if (viewerRef.current) {
            applyPostAndGround(viewerRef.current)
        }
    }, [applyPostAndGround, pp, scenePreset, lighting, bgColor, backdropConfig])

    useEffect(() => {
        if (viewerRef.current && showHotspots) {
            projectHotspotsNow(viewerRef.current, true)
        }
    }, [showHotspots, projectHotspotsNow])

    // ─── 8. React to explicit quality/resolution tier or significant viewport width change ─
    useEffect(() => {
        const viewer = viewerRef.current
        if (!viewer) return
        applyGpuOptimizations(viewer, propsRef.current.pp?.progressiveFrames ?? 36, qualityTier)
        applyPostAndGround(viewer)
    }, [qualityTier, applyPostAndGround])

    useEffect(() => {
        let timer = null
        let lastWidth = typeof window !== 'undefined' ? window.innerWidth : 1280
        const handleResize = () => {
            const nextWidth = window.innerWidth
            if (Math.abs(nextWidth - lastWidth) < 24) return
            lastWidth = nextWidth
            clearTimeout(timer)
            timer = setTimeout(() => {
                const viewer = viewerRef.current
                if (!viewer) return
                applyGpuOptimizations(viewer, propsRef.current.pp?.progressiveFrames ?? 36, propsRef.current.qualityTier)
                applyPostAndGround(viewer)
            }, 180)
        }
        window.addEventListener('resize', handleResize)
        const container = canvasRef.current?.parentElement
        const ro = typeof ResizeObserver === 'function' && container
            ? new ResizeObserver(() => {
                clearTimeout(timer)
                timer = setTimeout(() => {
                    const viewer = viewerRef.current
                    if (!viewer) return
                    viewer.resize?.()
                    projectHotspotsNow(viewer, true)
                }, 80)
            })
            : null
        ro?.observe(container)
        return () => {
            clearTimeout(timer)
            window.removeEventListener('resize', handleResize)
            ro?.disconnect()
        }
    }, [applyPostAndGround, projectHotspotsNow])

    return (
        <div
            className="aurum-engine-container"
            style={{ width: '100%', height: '100%', position: 'relative', background: 'transparent' }}
        >
            <canvas
                ref={canvasRef}
                id={embedMode ? 'aurum-landing-canvas' : 'aurum-studio-canvas'}
                style={{ width: '100%', height: '100%', display: 'block', outline: 'none', cursor: 'grab', touchAction: 'none' }}
            />
        </div>
    )
}
