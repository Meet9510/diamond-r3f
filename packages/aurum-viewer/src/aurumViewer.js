/**
 * @aurum/viewer (aurum-viewer-sdk)
 * Drop-in Real-Time 3D Jewelry Viewer SDK — Kakadiya Technologies
 */
import {
    AmbientLight,
    Color,
    CoreViewerApp,
    DRACOLoader2,
    DiamondMaterial,
    DirectionalLight,
    FileTransferPlugin,
    GLTFAnimationPlugin,
    GLTFMeshOptPlugin,
    GemRefractionPlugin,
    KTX2LoadPlugin,
    MaterialConfiguratorPlugin,
    Mesh,
    MeshBasicMaterial,
    OrthographicCamera,
    OutlinePlugin,
    PickingPlugin,
    PlaneGeometry,
    CanvasSnipperPlugin,
    RainbowDiamondPlugin,
    Rhino3dmLoadPlugin,
    SRGBColorSpace,
    Scene,
    SwitchNodePlugin,
    Texture,
} from '@aurum/render-core'
import { SelectionManager } from '../../../src/engine/SelectionManager.js'
import { ShaderPipeline } from '../../../src/engine/ShaderPipeline.js'
import {
    animateToCameraPreset,
    applyGpuOptimizations,
    buildSceneHierarchy,
    enforceCameraNearFar,
    exportSnapshot,
    installSmoothBackgroundTonemap,
    resetCameraView,
    updateBloom,
    updateCameraFov,
    updateGround,
    updateProgressive,
    updateSceneBackdrop,
    updateTonemap,
} from '../../../src/engine/PluginManager.js'
import { getDefaultQualityTier, getDeviceQualityProfile } from '../../../src/engine/qualityProfiles.js'
import {
    BACKGROUND_SWATCHES,
    CAMERA_VIEWS,
    GEM_PRESETS,
    METAL_PRESETS,
    STUDIO_MODELS,
} from '../../../src/frontend/presets/presets.js'
import watermarkDarkUri from '../../../public/images/aurum-watermark.png?inline'
import watermarkLightUri from '../../../public/images/aurum-watermark-light.png?inline'
import crestBadgeUri from '../../../public/images/aurum-logo-badge.png?inline'

export const VERSION = '2.0.0'
export { METAL_PRESETS, GEM_PRESETS, BACKGROUND_SWATCHES, CAMERA_VIEWS, STUDIO_MODELS }

const SDK_STYLE_ID = 'aurum-viewer-sdk-styles'

function ensureSdkStyles() {
    if (typeof document === 'undefined' || document.getElementById(SDK_STYLE_ID)) return
    const style = document.createElement('style')
    style.id = SDK_STYLE_ID
    style.textContent = `
.au-sdk-root {
    position: relative;
    width: 100%;
    height: 100%;
    min-height: 240px;
    overflow: hidden;
    background: #FAF8F4;
    font-family: 'Inter', 'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif;
    color: #1E1B18;
    -webkit-user-select: none;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
}
.au-sdk-root *, .au-sdk-root *::before, .au-sdk-root *::after {
    box-sizing: border-box;
}
.au-sdk-canvas {
    width: 100%;
    height: 100%;
    display: block;
    outline: none;
}
.au-sdk-loader {
    position: absolute;
    inset: 0;
    z-index: 30;
    background: #FAF8F4;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
    opacity: 1;
    visibility: visible;
    transition: opacity 0.34s ease, visibility 0.34s ease;
}
.au-sdk-loader.is-ready {
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
}
.au-sdk-loader-card {
    width: 100%;
    max-width: 360px;
    border-radius: 20px;
    padding: 32px 28px;
    background: #FFFFFF;
    border: 1px solid #E6DFD5;
    box-shadow: 0 24px 64px rgba(30, 27, 24, 0.08);
    text-align: center;
}
.au-sdk-loader-badge {
    width: 56px;
    height: 56px;
    margin: 0 auto 14px;
    border-radius: 14px;
    background: #FAF8F4;
    border: 1px solid #E6DFD5;
    display: grid;
    place-items: center;
    overflow: hidden;
}
.au-sdk-loader-badge img {
    width: 40px;
    height: 40px;
    object-fit: contain;
    display: block;
    pointer-events: none;
}
.au-sdk-loader-title {
    margin: 0 0 6px;
    font-size: 19px;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: #1E1B18;
}
.au-sdk-loader-stage {
    margin: 0 0 12px;
    font-size: 13px;
    color: #625A52;
}
.au-sdk-loader-file {
    display: inline-block;
    font-size: 11px;
    font-weight: 600;
    color: #9E7B38;
    background: #F3EFE6;
    padding: 4px 12px;
    border-radius: 999px;
    margin-bottom: 16px;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.au-sdk-loader-track {
    width: 100%;
    height: 5px;
    border-radius: 999px;
    background: #F3EFE7;
    overflow: hidden;
    margin-bottom: 12px;
}
.au-sdk-loader-fill {
    height: 100%;
    width: 10%;
    border-radius: 999px;
    background: #C5A059;
    transition: width 0.2s ease;
}
.au-sdk-loader-meta {
    display: flex;
    justify-content: space-between;
    font-size: 11.5px;
    font-weight: 600;
    color: #847B71;
}
.au-sdk-card {
    position: absolute;
    right: 14px;
    bottom: 14px;
    z-index: 15;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 8px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.88);
    border: 1px solid rgba(30, 27, 24, 0.1);
    backdrop-filter: blur(14px);
    -webkit-backdrop-filter: blur(14px);
    box-shadow: 0 10px 28px rgba(30, 27, 24, 0.1);
}
.au-sdk-btn {
    height: 30px;
    padding: 0 11px;
    border: none;
    border-radius: 999px;
    background: transparent;
    color: #1E1B18;
    font-family: inherit;
    font-size: 11.5px;
    font-weight: 600;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    transition: background 0.16s ease, color 0.16s ease;
}
.au-sdk-btn:hover {
    background: rgba(30, 27, 24, 0.06);
}
.au-sdk-btn.active {
    background: #C5A059;
    color: #1E1B18;
}
`
    document.head.appendChild(style)
}

function resolveBase(basePath) {
    if (basePath === '/') return '/'
    if (basePath) return basePath.replace(/\/+$/, '')
    if (typeof document !== 'undefined') {
        const s = document.currentScript?.src || (typeof window !== 'undefined' && window.__AURUM_SDK_SCRIPT_SRC__) || ''
        if (s && /\/(packages\/aurum-viewer\/dist|sdk)\//i.test(s)) {
            return s.replace(/\/(packages\/aurum-viewer\/dist|sdk)\/.*$/i, '') || '/'
        }
    }
    return ''
}

function resolveAssetUrl(relOrAbs, basePath) {
    if (!relOrAbs) return ''
    if (/^(https?:|blob:|data:|\/)/i.test(relOrAbs)) return relOrAbs
    const base = resolveBase(basePath)
    if (!base) return relOrAbs
    if (base === '/') return `/${relOrAbs.replace(/^\.?\//, '')}`
    return `${base}/${relOrAbs.replace(/^\.?\//, '')}`
}

function configureSdkDecoders(project = {}) {
    const libsRoot = project.decodersPath
        ? project.decodersPath.replace(/\/+$/, '')
        : (() => {
            const rb = resolveBase(project.basePath)
            if (!rb || rb === '/') return '/libs'
            return `${rb}/libs`
        })()
    if (DRACOLoader2) DRACOLoader2.DRACO_LIBRARY_PATH = `${libsRoot}/draco/`
    if (KTX2LoadPlugin) KTX2LoadPlugin.TRANSCODER_LIBRARY_PATH = `${libsRoot}/basis/`
    if (GLTFMeshOptPlugin) GLTFMeshOptPlugin.DECODER_URL = `${libsRoot}/meshopt/meshopt_decoder.module.js`
}

function isHexDark(hex = '#FAF8F4') {
    const c = (hex || '#FAF8F4').replace('#', '')
    const full = c.length === 3 ? c.split('').map((x) => x + x).join('') : c.padEnd(6, '0')
    const n = parseInt(full.slice(0, 6), 16)
    if (Number.isNaN(n)) return false
    const r = (n >> 16) & 255
    const g = (n >> 8) & 255
    const b = n & 255
    return (0.299 * r + 0.587 * g + 0.114 * b) < 135
}

function resolveMetal(presetIdOrHex) {
    if (!presetIdOrHex) return METAL_PRESETS[1]
    const found = METAL_PRESETS.find((m) => m.id === presetIdOrHex || m.name.toLowerCase() === String(presetIdOrHex).toLowerCase())
    if (found) return found
    return { id: 'custom', name: 'Custom', hex: presetIdOrHex, metalness: 1.0, roughness: 0.04, reflectivity: 0.55 }
}

function resolveGem(presetIdOrHex) {
    if (!presetIdOrHex) return GEM_PRESETS[0]
    const found = GEM_PRESETS.find((g) => g.id === presetIdOrHex || g.name.toLowerCase() === String(presetIdOrHex).toLowerCase())
    if (found) return found
    return { id: 'custom', name: 'Custom', color: presetIdOrHex, ior: 2.417, dispersion: 0.02, bounces: 5 }
}

/**
 * Create a Texture directly from an embedded inline data-URI PNG so WebGL can render it
 * inside the framebuffer with zero HTML/DOM node exposure and zero external asset requests.
 */
function createInlineTexture(dataUri, onReady) {
    const tex = new Texture()
    tex.colorSpace = SRGBColorSpace
    tex.generateMipmaps = true
    const img = new Image()
    img.onload = () => {
        tex.image = img
        tex.needsUpdate = true
        onReady?.(img)
    }
    img.src = dataUri
    return tex
}

export class Viewer extends EventTarget {
    constructor(containerOrSelector, project = {}, options = {}) {
        super()
        ensureSdkStyles()

        const host = typeof containerOrSelector === 'string'
            ? document.querySelector(containerOrSelector)
            : containerOrSelector
        if (!host) throw new Error('[AurumViewer] Container element not found.')

        this._host = host
        this._project = {
            basePath: '',
            bgColor: '#FAF8F4',
            metalPreset: 'yellow-gold',
            gemPreset: 'diamond-white',
            heroPosition: [0.35, 0.88, -0.92],
            autoCenter: true,
            autoScale: true,
            autoScaleRadius: 2.0,
            ...project,
        }
        // Note: Canvas watermark is strictly enforced right now (not toggleable via options)
        this._options = {
            showCard: options.showCard !== false,
            enablePan: options.enablePan !== false,
            enableZoom: options.enableZoom !== false,
            enableRotate: options.enableRotate !== false,
            autoRotate: Boolean(options.autoRotate),
            autoRotateSpeed: Number(options.autoRotateSpeed ?? 1.5),
            qualityTier: options.qualityTier || 'auto',
            progressiveFrames: options.progressiveFrames,
            envIntensity: Number(options.envIntensity ?? 1.08),
            gemEnvIntensity: Number(options.gemEnvIntensity ?? 1.25),
            cameraFov: Number(options.cameraFov ?? 25),
        }

        this._disposed = false
        this._selection = new SelectionManager()
        this._pipeline = new ShaderPipeline()
        this._viewer = null
        this._modelKey = null
        this._envLoaded = null
        this._gemEnvLoaded = null
        this._hasAuthored = false
        this._activeMetal = resolveMetal(this._project.metalPreset)
        this._activeGem = resolveGem(this._project.gemPreset)
        this._activeBgColor = this._resolveBgColor(this._project.bgColor)
        this._exporting = false

        this._mountDom()
        this._initPromise = this._boot()
    }

    get container() { return this._root }
    get canvas() { return this._canvas }
    getViewerApp() { return this._viewer }

    _resolveBgColor(hexOrId) {
        if (!hexOrId) return '#FAF8F4'
        const sw = BACKGROUND_SWATCHES.find((b) => b.id === hexOrId)
        return sw ? (sw.bgColor || sw.outerColor || '#FAF8F4') : hexOrId
    }

    _mountDom() {
        const root = document.createElement('div')
        root.className = 'au-sdk-root'
        root.addEventListener('selectstart', (e) => e.preventDefault())
        root.addEventListener('dragstart', (e) => e.preventDefault())

        const canvas = document.createElement('canvas')
        canvas.className = 'au-sdk-canvas'
        root.appendChild(canvas)

        // Built-in Aurum Studio 3D Loading Screen
        const loader = document.createElement('div')
        loader.className = 'au-sdk-loader'
        loader.innerHTML = `
            <div class="au-sdk-loader-card">
                <div class="au-sdk-loader-badge"><img alt="Aurum Studio 3D" /></div>
                <h2 class="au-sdk-loader-title">Aurum Studio 3D</h2>
                <p class="au-sdk-loader-stage">Loading CAD Geometry &amp; Meshes</p>
                <div class="au-sdk-loader-file" style="display:none;"></div>
                <div class="au-sdk-loader-track"><div class="au-sdk-loader-fill"></div></div>
                <div class="au-sdk-loader-meta">
                    <span>Kakadiya Technologies</span>
                    <span class="au-sdk-loader-pct">8%</span>
                </div>
            </div>
        `
        loader.querySelector('img').src = crestBadgeUri
        root.appendChild(loader)

        let cardEl = null
        if (this._options.showCard) {
            cardEl = document.createElement('div')
            cardEl.className = 'au-sdk-card'
            cardEl.innerHTML = `
                <button type="button" class="au-sdk-btn" data-act="reset" title="Reset Camera">Reset</button>
                <button type="button" class="au-sdk-btn ${this._options.autoRotate ? 'active' : ''}" data-act="rotate" title="Toggle 360° Orbit">360°</button>
                <button type="button" class="au-sdk-btn" data-act="snap" title="Download PNG Snapshot">Snapshot</button>
            `
            cardEl.addEventListener('click', (e) => {
                const btn = e.target?.closest?.('[data-act]')
                if (!btn) return
                const act = btn.getAttribute('data-act')
                if (act === 'reset') this.resetView()
                else if (act === 'rotate') {
                    const next = !this._options.autoRotate
                    this.setAutoRotate(next)
                    btn.classList.toggle('active', next)
                } else if (act === 'snap') {
                    this.takeSnapshot()
                }
            })
            root.appendChild(cardEl)
        }

        this._host.innerHTML = ''
        this._host.appendChild(root)
        this._root = root
        this._canvas = canvas
        this._loaderEl = loader
        this._stageEl = loader.querySelector('.au-sdk-loader-stage')
        this._fileEl = loader.querySelector('.au-sdk-loader-file')
        this._fillEl = loader.querySelector('.au-sdk-loader-fill')
        this._pctEl = loader.querySelector('.au-sdk-loader-pct')
    }

    _updateLoader({ progress = 0, file = '', isReady = false }) {
        const pct = Math.max(6, Math.min(100, Math.round(progress)))
        if (this._fillEl) this._fillEl.style.width = `${pct}%`
        if (this._pctEl) this._pctEl.textContent = `${pct}%`
        if (this._stageEl) {
            this._stageEl.textContent = pct < 38
                ? 'Loading CAD Geometry & Meshes'
                : pct < 78
                    ? 'Calibrating Gemstone Refraction & HDRI'
                    : 'Preparing Studio Lighting'
        }
        if (this._fileEl) {
            if (file) {
                this._fileEl.style.display = 'inline-block'
                this._fileEl.textContent = file
            } else {
                this._fileEl.style.display = 'none'
            }
        }
        if (isReady && this._loaderEl) {
            this._loaderEl.classList.add('is-ready')
            clearTimeout(this._hideLoaderTimer)
            this._hideLoaderTimer = setTimeout(() => {
                if (!this._disposed && this._loaderEl?.classList.contains('is-ready')) {
                    this._loaderEl.style.display = 'none'
                }
            }, 360)
        } else if (!isReady && this._loaderEl) {
            clearTimeout(this._hideLoaderTimer)
            this._loaderEl.style.display = 'flex'
            this._loaderEl.classList.remove('is-ready')
        }
        const detail = { progress: pct, file, isReady }
        this.dispatchEvent(new CustomEvent('aurum-load-progress', { detail }))
        window.dispatchEvent(new CustomEvent('aurum-load-progress', { detail }))
    }

    /**
     * Render single-color Aurum emblem strictly inside the WebGL `<canvas>` framebuffer.
     * Zero DOM watermark tag is created and the seal cannot be toggled off.
     */
    _installCanvasWatermark(viewer) {
        if (!viewer) return
        const wmScene = new Scene()
        const wmCam = new OrthographicCamera(0, 800, 600, 0, -1, 1)
        const darkTex = createInlineTexture(watermarkDarkUri, () => viewer.setDirty?.())
        const lightTex = createInlineTexture(watermarkLightUri, () => viewer.setDirty?.())

        const wmMat = new MeshBasicMaterial({
            map: darkTex,
            transparent: true,
            opacity: 0.84,
            toneMapped: false,
            depthTest: false,
            depthWrite: false,
        })
        const wmMesh = new Mesh(new PlaneGeometry(1, 1), wmMat)
        wmMesh.frustumCulled = false
        wmScene.add(wmMesh)

        this._wmDarkTex = darkTex
        this._wmLightTex = lightTex
        this._wmGeo = wmMesh.geometry
        this._wmMat = wmMat

        viewer.addEventListener?.('postRender', () => {
            if (this._disposed || this._exporting) return
            const threeRenderer = viewer?.renderer?.rendererObject
            if (!threeRenderer || threeRenderer.getRenderTarget?.() !== null) return

            const useLight = isHexDark(this._activeBgColor)
            const activeTex = useLight ? lightTex : darkTex
            const img = activeTex?.image
            if (!img || !img.width || !img.height) return

            if (wmMat.map !== activeTex) {
                wmMat.map = activeTex
                wmMat.needsUpdate = true
            }

            const cw = this._canvas.clientWidth || this._canvas.width || 800
            const ch = this._canvas.clientHeight || this._canvas.height || 600
            const aspect = img.width / Math.max(1, img.height)
            const targetH = Math.max(18, Math.min(26, Math.round(ch * 0.036)))
            const targetW = Math.round(targetH * aspect)
            const padX = Math.max(16, Math.round(cw * 0.02))
            const padY = Math.max(14, Math.round(ch * 0.022))

            wmCam.left = 0
            wmCam.right = cw
            wmCam.top = ch
            wmCam.bottom = 0
            wmCam.updateProjectionMatrix()

            wmMesh.scale.set(targetW, targetH, 1)
            wmMesh.position.set(padX + targetW * 0.5, padY + targetH * 0.5, 0)

            const prevTarget = threeRenderer.getRenderTarget?.() ?? null
            const prevAutoClear = threeRenderer.autoClear
            const prevToneMapping = threeRenderer.toneMapping
            const prevScissor = threeRenderer.getScissorTest?.() ?? false

            threeRenderer.setRenderTarget(null)
            threeRenderer.autoClear = false
            threeRenderer.setScissorTest?.(false)
            threeRenderer.toneMapping = 0
            threeRenderer.render(wmScene, wmCam)
            threeRenderer.toneMapping = prevToneMapping
            threeRenderer.setScissorTest?.(prevScissor)
            threeRenderer.autoClear = prevAutoClear
            threeRenderer.setRenderTarget(prevTarget)
        })
    }

    async _boot() {
        configureSdkDecoders(this._project)
        const resolvedTier = this._options.qualityTier === 'auto' ? getDefaultQualityTier() : this._options.qualityTier
        const profile = getDeviceQualityProfile(resolvedTier)

        const viewer = new CoreViewerApp({
            canvas: this._canvas,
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
        if (this._disposed) { viewer.dispose(); return }

        const frameFade = viewer.getPluginByType?.('FrameFade')
        if (frameFade) {
            frameFade.isEditor = true
            frameFade.enabled = false
            frameFade.stopTransition?.()
            frameFade.disable?.('aurum-sdk')
        }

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

        viewer.renderer?.refreshPipeline?.()
        if (viewer.scene) {
            viewer.scene.fixedEnvMapDirection = true
            viewer.scene.addEventListener?.('activeCameraChange', () => enforceCameraNearFar(viewer))
        }
        enforceCameraNearFar(viewer)

        const frames = this._options.progressiveFrames ?? profile.maxProgressiveFrames
        applyGpuOptimizations(viewer, frames, resolvedTier)
        updateProgressive(viewer, { enabled: true, maxFrameCount: frames, jitter: true, qualityTier: resolvedTier })

        const keyLight = new DirectionalLight('#ffffff', 0)
        keyLight.visible = false
        const ambLight = new AmbientLight('#ffffff', 0)
        ambLight.visible = false
        viewer.scene.add(keyLight)
        viewer.scene.add(ambLight)

        const controls = viewer.scene.activeCamera?.getControls?.()
        if (controls) {
            controls.enableDamping = true
            controls.dampingFactor = 0.08
            if ('enablePan' in controls) controls.enablePan = this._options.enablePan
            if ('enableZoom' in controls) controls.enableZoom = this._options.enableZoom
            if ('enableRotate' in controls) controls.enableRotate = this._options.enableRotate
            controls.autoRotate = this._options.autoRotate
            controls.autoRotateSpeed = this._options.autoRotateSpeed
        }

        this._selection.attachPlugins(viewer, (mesh) => {
            this.dispatchEvent(new CustomEvent('aurum-mesh-selected', { detail: { mesh } }))
            window.dispatchEvent(new CustomEvent('aurum-mesh-selected', { detail: { mesh } }))
        }, { enabled: true, autoFocus: false, multiSelectEnabled: false })

        const importer = viewer.assetManager?.importer
        if (importer) {
            importer.addEventListener('onStart', (e) => {
                this._updateLoader({ progress: 12, file: (e?.url || '').split('/').pop(), isReady: false })
            })
            importer.addEventListener('onProgress', (e) => {
                const pct = e?.total > 0 ? Math.min(92, Math.round((e.loaded / e.total) * 92)) : 48
                this._updateLoader({ progress: pct, file: (e?.url || '').split('/').pop(), isReady: false })
            })
        }

        this._viewer = viewer
        this._installCanvasWatermark(viewer)

        this._ro = typeof ResizeObserver === 'function'
            ? new ResizeObserver(() => viewer.resize?.())
            : null
        this._ro?.observe(this._root)

        const readyDetail = { viewer: this }
        this.dispatchEvent(new CustomEvent('aurum-viewer-ready', { detail: readyDetail }))
        window.dispatchEvent(new CustomEvent('aurum-viewer-ready', { detail: readyDetail }))

        if (this._project.modelUrl || this._project.modelId) {
            await this.render(this._project)
        } else {
            this._updateLoader({ progress: 100, file: '', isReady: true })
        }
    }

    _ensureGemMaterials(viewer) {
        if (!viewer?.scene?.modelRoot) return 0
        const dp = viewer.getPluginByType?.('Diamond')
        let existing = 0
        let converted = false
        viewer.scene.modelRoot.traverse((obj) => {
            if (!obj.isMesh || obj.userData?.isGroundMesh || obj.name === 'Ground Plane') return
            const cat = this._selection.classifyMesh(obj)
            const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material
            if (mat?.isDiamondMaterial) { existing += 1; return }
            if (cat !== 'gem' || !mat || !dp) return
            if (obj.modelObject?.isMesh && obj.setMaterial) {
                dp.makeDiamondMesh(obj, { cacheKey: obj.name || obj.uuid, normalMapRes: 512, normalMapPrecision: 'medium' }, {
                    isDiamondMaterialParameters: true,
                    color: mat.color ? mat.color.clone() : new Color('#fcfcfc'),
                })
                converted = true
            } else {
                const dm = new DiamondMaterial({ color: mat.color ? mat.color.clone() : new Color('#fcfcfc') })
                dm.name = mat.name || obj.name || 'diamond'
                dp.prepareDiamondMesh(obj, { cacheKey: obj.name || obj.uuid, normalMapRes: 512, normalMapPrecision: 'medium' })
                dm.envMaps = dp.getEnvMaps()
                obj.material = dm
                converted = true
            }
        })
        if (converted && dp) dp.refreshEnvMaps?.()
        return existing
    }

    _applyMaterials(category = 'both') {
        const viewer = this._viewer
        if (!viewer?.scene?.modelRoot) return
        const m = this._activeMetal
        const g = this._activeGem
        const envInt = this._options.envIntensity
        viewer.scene.modelRoot.traverse((obj) => {
            if (!obj.isMesh || obj.userData?.isGroundMesh || obj.name === 'Ground Plane') return
            const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material
            if (!mat) return
            const cat = this._selection.getMeshCategory(obj)
            const isGem = cat === 'gem' || Boolean(mat.isDiamondMaterial)
            if (isGem && (category === 'both' || category === 'gem') && mat.isDiamondMaterial) {
                this._pipeline.applyDiamondOptics(mat, g, g.color, envInt)
            } else if (!isGem && (category === 'both' || category === 'metal')) {
                this._pipeline.applyMetalOptics(viewer, mat, {
                    colorHex: m.hex,
                    metalControls: {
                        metalness: m.metalness ?? 1.0,
                        roughness: m.roughness ?? 0.04,
                        clearcoat: m.clearcoat ?? 0,
                        reflectivity: m.reflectivity ?? 0.56,
                    },
                    envIntensity: envInt,
                })
            }
        })
        viewer.setDirty?.()
    }

    async render(nextProject = {}) {
        this._project = { ...this._project, ...nextProject }
        if (!this._viewer) await this._initPromise
        if (this._disposed || !this._viewer) return

        configureSdkDecoders(this._project)
        const viewer = this._viewer
        const modelRef = this._project.modelUrl
            || (this._project.modelId ? `models/${this._project.modelId}` : STUDIO_MODELS[0].path)
        const resolvedModel = resolveAssetUrl(modelRef, this._project.basePath)

        this._updateLoader({ progress: 15, file: resolvedModel.split('/').pop(), isReady: false })

        try {
            this._selection.clearSelection()
            viewer.scene.disposeSceneModels?.()
            await viewer.load(resolvedModel, {
                autoCenter: this._project.autoCenter !== false,
                autoScale: this._project.autoScale !== false,
                autoScaleRadius: Number(this._project.autoScaleRadius || 2.0),
            })
            if (this._disposed) return

            const existingGems = this._ensureGemMaterials(viewer)
            this._selection.prepareSceneForPicking(viewer, { enabled: true })
            this._hasAuthored = existingGems > 0

            if (this._project.metalPreset) this._activeMetal = resolveMetal(this._project.metalPreset)
            if (this._project.gemPreset) this._activeGem = resolveGem(this._project.gemPreset)
            if (!this._hasAuthored || nextProject.metalPreset || nextProject.gemPreset) {
                this._applyMaterials('both')
            }

            if (this._project.bgColor) this._activeBgColor = this._resolveBgColor(this._project.bgColor)
            updateSceneBackdrop(viewer, { bgColor: this._activeBgColor, bgType: 'solid', matteEnabled: false })

            const envRel = this._project.envUrl || 'presets/environment/env-metal-gem-1.hdr'
            const envUrl = resolveAssetUrl(envRel, this._project.basePath)
            if (envUrl && envUrl !== this._envLoaded) {
                this._envLoaded = envUrl
                await viewer.setEnvironmentMap(envUrl, { setBackground: false })
            }
            if (viewer.scene) viewer.scene.environmentIntensity = this._options.envIntensity

            const gemEnvRel = this._project.gemEnvUrl !== undefined ? this._project.gemEnvUrl : 'presets/environment/env-gem-2.hdr'
            const gemEnvUrl = resolveAssetUrl(gemEnvRel, this._project.basePath)
            const dp = viewer.getPluginByType?.('Diamond')
            if (dp && gemEnvUrl && gemEnvUrl !== this._gemEnvLoaded) {
                this._gemEnvLoaded = gemEnvUrl
                const tex = await viewer.assetManager?.importer?.importSingle?.(gemEnvUrl)
                if (tex && !this._disposed) {
                    dp.envMap = tex
                    dp.forceSceneEnvMap = false
                    dp.refreshEnvMaps?.()
                }
            }

            installSmoothBackgroundTonemap(viewer)
            updateTonemap(viewer, { enabled: true, toneMapping: 'aces', exposure: 1.0, saturation: 1.04, contrast: 1.0, tonemapBackground: false })
            updateBloom(viewer, { enabled: false })
            updateGround(viewer, {
                enabled: true,
                bakedShadows: true,
                autoBakeShadows: true,
                groundReflection: false,
                physicalReflections: false,
                transparent: true,
                blendMode: 'infinity',
                size: 26,
                yOffset: 0.018,
                color: '#2C2623',
                roughness: 0.92,
                metalness: 0.0,
                opacity: 1.0,
                shadowFrustumSize: 22,
                shadowSpread: 0.48,
                shadowFocus: 0.76,
                shadowIntensity: 0.28,
            })

            viewer.renderer?.refreshPipeline?.()
            updateCameraFov(viewer, this._options.cameraFov)
            await resetCameraView(viewer, 420, this._project.heroPosition)
            enforceCameraNearFar(viewer)

            if (this._project.cameraView) {
                await this.setCameraView(this._project.cameraView)
            }

            viewer.getPluginByType?.('Ground')?.bakeShadows?.()
            viewer.setDirty?.()
            viewer.renderer?.render?.()

            const detail = { viewer: this, modelUrl: resolvedModel, hierarchy: this.getHierarchy() }
            this.dispatchEvent(new CustomEvent('aurum-scene-ready', { detail }))
            window.dispatchEvent(new CustomEvent('aurum-scene-ready', { detail }))
        } catch (err) {
            console.error('[AurumViewer] Load error:', err)
            this.dispatchEvent(new CustomEvent('aurum-error', { detail: { error: err } }))
        } finally {
            if (!this._disposed) this._updateLoader({ progress: 100, file: '', isReady: true })
        }
    }

    setMetal(presetIdOrHex) {
        this._activeMetal = resolveMetal(presetIdOrHex)
        this._applyMaterials('metal')
    }

    setGem(presetIdOrHex) {
        this._activeGem = resolveGem(presetIdOrHex)
        this._applyMaterials('gem')
    }

    setBackground(hexOrSwatchId) {
        this._activeBgColor = this._resolveBgColor(hexOrSwatchId)
        if (!this._viewer) return
        const dark = isHexDark(this._activeBgColor)
        updateSceneBackdrop(this._viewer, { bgColor: this._activeBgColor, bgType: 'solid', matteEnabled: false })
        updateGround(this._viewer, {
            enabled: true,
            bakedShadows: true,
            autoBakeShadows: true,
            transparent: true,
            blendMode: 'infinity',
            color: dark ? '#05070c' : '#2C2623',
            shadowIntensity: dark ? 0.55 : 0.28,
        })
        this._viewer.setDirty?.()
    }

    async setCameraView(viewIdOrIndex) {
        if (!this._viewer) return
        const preset = typeof viewIdOrIndex === 'number'
            ? CAMERA_VIEWS[viewIdOrIndex]
            : CAMERA_VIEWS.find((v) => v.id === viewIdOrIndex || v.name.toLowerCase() === String(viewIdOrIndex).toLowerCase())
        if (preset) await animateToCameraPreset(this._viewer, preset, 620)
    }

    async resetView(durationMs = 550) {
        if (!this._viewer) return
        await resetCameraView(this._viewer, durationMs, this._project.heroPosition)
    }

    setAutoRotate(enabled) {
        this._options.autoRotate = Boolean(enabled)
        const controls = this._viewer?.scene?.activeCamera?.getControls?.()
        if (controls) {
            controls.autoRotate = this._options.autoRotate
            controls.autoRotateSpeed = this._options.autoRotateSpeed
        }
        this._viewer?.setDirty?.()
    }

    setQualityTier(tier = 'auto') {
        const norm = tier === 'auto' ? getDefaultQualityTier() : tier
        this._options.qualityTier = norm
        if (!this._viewer) return
        const prof = getDeviceQualityProfile(norm)
        applyGpuOptimizations(this._viewer, prof.maxProgressiveFrames, norm)
        updateProgressive(this._viewer, { enabled: true, maxFrameCount: prof.maxProgressiveFrames, jitter: true, qualityTier: norm })
    }

    async takeSnapshot(filename = `aurum-studio-3d-${Date.now()}.png`) {
        if (!this._viewer) return false
        const useLight = isHexDark(this._activeBgColor)
        this._exporting = true
        try {
            return await exportSnapshot(this._viewer, {
                filename,
                progressiveFrames: 18,
                mimeType: 'image/png',
                watermark: {
                    enabled: true,
                    src: useLight ? watermarkLightUri : watermarkDarkUri,
                    opacity: 0.78,
                },
            })
        } finally {
            this._exporting = false
            this._viewer.setDirty?.()
        }
    }

    getHierarchy() {
        return this._viewer ? buildSceneHierarchy(this._viewer) : []
    }

    dispose() {
        this._disposed = true
        clearTimeout(this._hideLoaderTimer)
        this._ro?.disconnect()
        this._wmDarkTex?.dispose?.()
        this._wmLightTex?.dispose?.()
        this._wmGeo?.dispose?.()
        this._wmMat?.dispose?.()
        this._viewer?.dispose?.()
        this._viewer = null
        if (this._host) this._host.innerHTML = ''
    }
}

export const MiniViewer = Viewer

export function loadModelById(modelId, basePath = '', container = '#root', options = {}) {
    const matched = STUDIO_MODELS.find((m) => m.id === modelId)
    const modelUrl = matched ? matched.path.replace(/^\//, '') : `models/${modelId}`
    return new Viewer(container, { modelUrl, modelId, basePath }, options)
}

export function loadModelByName(fileName, basePath = '', container = '#root', options = {}) {
    const clean = String(fileName || '').replace(/^\/+/, '')
    const modelUrl = clean.includes('/') ? clean : `models/${clean}`
    return new Viewer(container, { modelUrl, basePath }, options)
}

export function setupAurumViewer(config = {}, container = '#root') {
    const basePath = config.basePath || ''
    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null
    const pathParam = params?.get('path')
    let modelUrl = config.modelUrl || config.project?.modelUrl
    if (!modelUrl && pathParam) {
        try { modelUrl = atob(pathParam) } catch { modelUrl = pathParam }
    }
    const modelId = params?.get('model') || config.modelId
    const project = {
        basePath,
        ...(config.project || {}),
        ...(modelUrl ? { modelUrl } : {}),
        ...(modelId ? { modelId } : {}),
    }
    return new Viewer(container, project, config.aurumViewerOptions || config.options || {})
}

if (typeof window !== 'undefined' && typeof customElements !== 'undefined' && !customElements.get('aurum-viewer')) {
    class AurumViewerElement extends HTMLElement {
        connectedCallback() {
            const project = {
                modelUrl: this.getAttribute('model-url') || 'models/solitaire_halo.glb',
                basePath: this.getAttribute('base-path') || '',
                envUrl: this.getAttribute('env-url') || undefined,
                gemEnvUrl: this.getAttribute('gem-env-url') || undefined,
                bgColor: this.getAttribute('bg-color') || '#FAF8F4',
                metalPreset: this.getAttribute('metal') || 'yellow-gold',
                gemPreset: this.getAttribute('gem') || 'diamond-white',
            }
            const opts = {
                autoRotate: this.getAttribute('auto-rotate') === 'true',
                showCard: this.getAttribute('show-card') !== 'false',
                qualityTier: this.getAttribute('quality') || 'auto',
            }
            this._instance = new Viewer(this, project, opts)
        }
        disconnectedCallback() {
            this._instance?.dispose()
            this._instance = null
        }
        get viewer() { return this._instance }
    }
    customElements.define('aurum-viewer', AurumViewerElement)
}
