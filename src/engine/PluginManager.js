/**
 * PluginManager.js — Pure Three.js Studio Post-Processing, Ground, Camera, Export & Tools
 *
 * Replaces all `@aurum/render-core` plugin dependencies with pure Three.js (`PostPipeline`,
 * `StudioGround`, `TransformControls`, `GLTFExporter`, Canvas2D procedural backdrops,
 * MediaRecorder 360 turntable, snapshot + watermark compositing, and animated views).
 */
import {
    Box3,
    CanvasTexture,
    Color,
    MeshPhysicalMaterial,
    SRGBColorSpace,
    TextureLoader,
    Vector3,
    VideoTexture,
} from 'three'
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { getDeviceQualityProfile, isCompactViewport } from './qualityProfiles'
import { syncDiamondUniforms, DEFAULT_DIAMOND_BOOST } from './DiamondShader'

export { getDeviceQualityProfile, isCompactViewport }

export const TONE_MAPPING_MODES = {
    none: 0,
    linear: 1,
    reinhard: 2,
    cineon: 3,
    aces: 4,
    uncharted2: 5,
    agx: 6,
}

export function installSmoothBackgroundTonemap() {
    // Handled natively inside PostPipeline.CombinedPostShader (tDepth > 0.9998 bypass).
}

function getCameraNearFarBounds(viewer) {
    const bounds = viewer?.scene?.getModelBounds?.()
    if (!bounds || bounds.isEmpty()) return { minNear: 0.04, maxFar: 180 }
    const size = bounds.getSize(new Vector3())
    const radius = Math.max(size.length() * 0.5, 0.25)
    return {
        minNear: Math.max(0.02, Math.min(0.18, radius * 0.015)),
        maxFar: Math.max(120, radius * 60),
    }
}

export function enforceCameraNearFar(viewer, { near = 0.08, far = 180 } = {}) {
    const cam = viewer?.camera
    if (!cam) return
    const { minNear, maxFar } = getCameraNearFarBounds(viewer)
    const nextNear = Math.max(minNear, Math.min(near, 0.25))
    const nextFar = Math.max(maxFar, far)
    let dirty = false
    if (Math.abs((cam.near || 0.1) - nextNear) > 0.002) {
        cam.near = nextNear
        dirty = true
    }
    if (Math.abs((cam.far || 100) - nextFar) > 1.0) {
        cam.far = nextFar
        dirty = true
    }
    if (dirty) cam.updateProjectionMatrix()
    const bounds = viewer?.scene?.getModelBounds?.()
    if (viewer?.controls && bounds && !bounds.isEmpty()) {
        const size = bounds.getSize(new Vector3())
        const radius = Math.max(size.length() * 0.5, 0.25)
        viewer.controls.minDistance = Math.max(0.55, radius * 0.58)
        viewer.controls.maxDistance = Math.max(18.0, radius * 14.0)
    }
}

export function attachSmoothZoom(controls, camera, domElement, onDirty = null) {
    if (!controls || !camera || !domElement) {
        return { step: () => false, cancel: () => {}, dispose: () => {} }
    }
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.zoomSpeed = 0.9
    controls.rotateSpeed = 0.85
    controls.panSpeed = 0.85

    let targetDist = null
    const dirVec = new Vector3()

    const onWheel = (event) => {
        if (!controls.enabled || !controls.enableZoom) return
        event.preventDefault()
        event.stopImmediatePropagation()

        let delta = Number(event.deltaY) || 0
        if (event.deltaMode === 1) delta *= 18
        else if (event.deltaMode === 2) delta *= 120
        delta = Math.max(-220, Math.min(220, delta))
        if (Math.abs(delta) < 0.01) return

        const minDist = Math.max(0.45, controls.minDistance || 0.65)
        const maxDist = Math.max(minDist + 2, Number.isFinite(controls.maxDistance) ? controls.maxDistance : 24)
        const curDist = Math.max(minDist, camera.position.distanceTo(controls.target))
        const anchor = targetDist !== null ? targetDist : curDist
        const sens = (event.ctrlKey ? 0.0038 : 0.00145) * (controls.zoomSpeed || 1.0)
        const ratio = Math.exp(delta * sens)
        targetDist = Math.max(minDist, Math.min(maxDist, anchor * ratio))
        onDirty?.()
    }

    const onTouchStart = () => {
        targetDist = null
    }

    domElement.addEventListener('wheel', onWheel, { passive: false, capture: true })
    domElement.addEventListener('touchstart', onTouchStart, { passive: true })

    return {
        step(dt = 0.016) {
            if (targetDist === null) return false
            const curDist = camera.position.distanceTo(controls.target)
            if (curDist < 1e-5) {
                targetDist = null
                return false
            }
            const minDist = Math.max(0.45, controls.minDistance || 0.65)
            const maxDist = Math.max(minDist + 2, Number.isFinite(controls.maxDistance) ? controls.maxDistance : 24)
            const clampedTarget = Math.max(minDist, Math.min(maxDist, targetDist))
            const safeDt = Math.min(0.05, Math.max(0.002, Number(dt) || 0.016))
            const alpha = 1 - Math.exp(-13.5 * safeDt)
            const nextDist = Math.exp(Math.log(curDist) + (Math.log(clampedTarget) - Math.log(curDist)) * alpha)

            dirVec.copy(camera.position).sub(controls.target)
            if (dirVec.lengthSq() < 1e-8) dirVec.set(0, 0, 1)
            dirVec.normalize()
            camera.position.copy(controls.target).addScaledVector(dirVec, nextDist)

            if (Math.abs(clampedTarget - nextDist) <= Math.max(0.0004, clampedTarget * 0.0004)) {
                camera.position.copy(controls.target).addScaledVector(dirVec, clampedTarget)
                targetDist = null
            }
            return true
        },
        cancel() {
            targetDist = null
        },
        dispose() {
            domElement.removeEventListener('wheel', onWheel, { capture: true })
            domElement.removeEventListener('touchstart', onTouchStart)
        },
    }
}

export function applyGpuOptimizations(viewer, maxFrames = null, qualityTier = null) {
    if (!viewer) return
    const resolvedTier = qualityTier ?? viewer.qualityTier ?? null
    const profile = getDeviceQualityProfile(resolvedTier)
    viewer.qualityTier = profile.tier

    if (viewer.renderer) {
        viewer.renderer.setPixelRatio(profile.baseDpr)
    }
    if (viewer.post) {
        const cw = viewer.canvas?.clientWidth || 1280
        const ch = viewer.canvas?.clientHeight || 720
        viewer.post.setSize(cw, ch, profile.baseDpr)
        viewer.post.state.progressive.maxFrameCount = Number(maxFrames ?? profile.maxProgressiveFrames)
    }
    if (viewer.ground) {
        viewer.ground.setReflectorResolution(profile.reflectorSize)
        viewer.ground.config.maxFrameNumber = profile.shadowMaxFrames
    }
    viewer.maxProgressiveFrames = Number(maxFrames ?? profile.maxProgressiveFrames)
    viewer.setDirty?.()
}

export function updateProgressive(viewer, { enabled = true, maxFrameCount = 36, qualityTier = null } = {}) {
    if (!viewer?.post) return
    const profile = getDeviceQualityProfile(qualityTier ?? viewer.qualityTier)
    const cap = Math.min(Number(maxFrameCount) || 36, profile.maxProgressiveFrames)
    viewer.post.state.progressive.enabled = Boolean(enabled)
    viewer.post.state.progressive.maxFrameCount = cap
    viewer.maxProgressiveFrames = cap
    viewer.setDirty?.()
}

export function updateTemporalAA(viewer, enabled = true) {
    if (!viewer?.post) return
    viewer.post.state.taa.enabled = Boolean(enabled)
    viewer.setDirty?.()
}

export function updateTonemap(viewer, opts = {}) {
    if (!viewer?.post) return
    const t = viewer.post.state.tonemap
    if (opts.enabled !== undefined) t.enabled = Boolean(opts.enabled)
    if (opts.exposure !== undefined) t.exposure = Number(opts.exposure)
    if (opts.saturation !== undefined) t.saturation = Number(opts.saturation)
    if (opts.contrast !== undefined) t.contrast = Number(opts.contrast)
    if (opts.tonemapBackground !== undefined) t.tonemapBackground = Boolean(opts.tonemapBackground)
    if (opts.toneMapping !== undefined) {
        const key = String(opts.toneMapping).toLowerCase()
        if (key in TONE_MAPPING_MODES) t.mode = TONE_MAPPING_MODES[key]
    }
    viewer.post.syncUniforms()
    viewer.setDirty?.()
}

export function updateBloom(viewer, opts = {}) {
    if (!viewer?.post) return
    const b = viewer.post.state.bloom
    if (opts.enabled !== undefined) b.enabled = Boolean(opts.enabled)
    if (opts.intensity !== undefined) b.intensity = Number(opts.intensity)
    if (opts.threshold !== undefined) b.threshold = Number(opts.threshold)
    if (opts.radius !== undefined) b.radius = Number(opts.radius)
    viewer.post.syncUniforms()
    viewer.setDirty?.()
}

export function updateSSAO(viewer, opts = {}) {
    if (!viewer?.post) return
    const profile = getDeviceQualityProfile(opts.qualityTier ?? viewer.qualityTier)
    const s = viewer.post.state.ssao
    s.enabled = profile.ssaoAllowed ? Boolean(opts.enabled ?? true) : false
    if (opts.intensity !== undefined) s.intensity = Number(opts.intensity)
    if (opts.radius !== undefined) s.radius = Number(opts.radius)
    viewer.post.syncUniforms()
    viewer.setDirty?.()
}

export function updateSSR(viewer, opts = {}) {
    if (!viewer?.post) return
    const profile = getDeviceQualityProfile(opts.qualityTier ?? viewer.qualityTier)
    const s = viewer.post.state.ssr
    s.enabled = profile.ssrAllowed ? Boolean(opts.enabled ?? true) : false
    if (opts.intensity !== undefined) s.intensity = Number(opts.intensity)
    if (opts.power !== undefined) s.power = Number(opts.power)
    viewer.post.syncUniforms()
    viewer.setDirty?.()
}

export function updateSSBevel(viewer, opts = {}) {
    if (!viewer?.post) return
    viewer.post.state.ssBevel = { enabled: Boolean(opts.enabled), radius: Number(opts.radius ?? 2) }
}

export function updateSSContactShadows(viewer, opts = {}) {
    if (!viewer?.post) return
    viewer.post.state.sscs = {
        enabled: Boolean(opts.enabled),
        intensity: Number(opts.intensity ?? 1.0),
        radius: Number(opts.radius ?? 0.015),
    }
}

export function updateDepthOfField(viewer, opts = {}) {
    if (!viewer?.post) return
    viewer.post.state.dof = { enabled: Boolean(opts.enabled) }
}

export function updateGround(viewer, opts = {}) {
    const ground = viewer?.ground
    if (!ground) return

    const cfg = ground.config
    let bakeChanged = false

    const wantReflection = Boolean(opts.groundReflection ?? cfg.groundReflection)
    const wantPhysical = Boolean(opts.physicalReflections ?? cfg.physicalReflections)
    const isMirrorFloor = Boolean(wantReflection && !wantPhysical)
    const wantBakedShadow = !isMirrorFloor && Boolean(opts.bakedShadows !== undefined ? opts.bakedShadows : cfg.bakedShadows)

    if (opts.enabled !== undefined) cfg.visible = Boolean(opts.enabled)
    if (cfg.bakedShadows !== wantBakedShadow) {
        cfg.bakedShadows = wantBakedShadow
        bakeChanged = true
    }
    cfg.groundReflection = wantReflection
    cfg.physicalReflections = wantPhysical
    if (opts.tonemapGround !== undefined) cfg.tonemapGround = Boolean(opts.tonemapGround)
    if (opts.limitCameraAboveGround !== undefined) cfg.limitCameraAboveGround = Boolean(opts.limitCameraAboveGround)
    if (opts.softContactShadow !== undefined) cfg.softContactShadow = Boolean(opts.softContactShadow)
    if (opts.floorMatte !== undefined) cfg.floorMatte = Number(opts.floorMatte) || 0
    if (opts.stageTint !== undefined) cfg.stageTint = opts.stageTint
    if (opts.groundBlendMode !== undefined) cfg.groundBlendMode = opts.groundBlendMode
    if (opts.groundMapMode !== undefined) cfg.groundMapMode = opts.groundMapMode
    if (opts.alphaVignette !== undefined) cfg.alphaVignette = Boolean(opts.alphaVignette)
    if (opts.autoFrustumSize !== undefined) cfg.autoFrustumSize = Boolean(opts.autoFrustumSize)
    if (opts.color !== undefined) cfg.color = opts.color
    if (opts.roughness !== undefined) cfg.roughness = Number(opts.roughness)
    if (opts.metalness !== undefined) cfg.metalness = Number(opts.metalness)
    if (opts.reflectivity !== undefined) cfg.reflectivity = Number(opts.reflectivity)
    if (opts.opacity !== undefined) cfg.opacity = Number(opts.opacity)
    if (opts.shadowIntensity !== undefined) {
        cfg.shadowIntensity = Number(opts.shadowIntensity)
        cfg.aoMapIntensity = Number(opts.shadowIntensity)
    }

    const blendMode = cfg.groundBlendMode || 'infinity'
    const profile = getDeviceQualityProfile(viewer.qualityTier)
    const targetMaxFrames = Math.max(16, Math.round(Number(opts.maxFrameNumber ?? profile.shadowMaxFrames ?? 96)))
    if (cfg.maxFrameNumber !== targetMaxFrames) {
        cfg.maxFrameNumber = targetMaxFrames
        bakeChanged = true
    }

    const targetSize = blendMode === 'plane'
        ? Math.max(Number(opts.size ?? 26), 72)
        : Math.max(2, Number(opts.size ?? cfg.size ?? 26))
    if (Math.abs((cfg.size ?? 26) - targetSize) > 0.01) {
        ground.setSize(targetSize)
        bakeChanged = true
    }

    const nextYOffset = Math.max(0.002, Math.abs(Number(opts.yOffset ?? cfg.yOffset ?? 0.002)) || 0.002)
    if (Math.abs((cfg.yOffset ?? 0.002) - nextYOffset) > 0.001) {
        cfg.yOffset = nextYOffset
        bakeChanged = true
    }

    const bounds = viewer.scene?.getModelBounds?.()
    if (bounds && !bounds.isEmpty()) {
        ground.setYPosition(bounds.min.y, bounds)
    }

    if (!cfg.autoFrustumSize && opts.shadowFrustumSize !== undefined) {
        const fs = Math.max(3.5, Number(opts.shadowFrustumSize))
        if (Math.abs((cfg.frustumSize || 6.5) - fs) > 0.05) {
            cfg.frustumSize = fs
            ground.setShadowFrustum(fs)
            bakeChanged = true
        }
    }
    if (opts.shadowSpread !== undefined) {
        const sp = Number(opts.shadowSpread)
        if (Math.abs((cfg.spread ?? 0.32) - sp) > 0.005) {
            cfg.spread = sp
            bakeChanged = true
        }
    }
    if (opts.shadowFocus !== undefined) {
        const f = Number(opts.shadowFocus)
        if (Math.abs((cfg.focus ?? 0.65) - f) > 0.005) {
            cfg.focus = f
            bakeChanged = true
        }
    }
    if (opts.shadowRadius !== undefined) {
        cfg.shadowRadius = Number(opts.shadowRadius)
    }
    if (opts.shadowDirection) {
        const d = opts.shadowDirection
        const nextDir = new Vector3(d[0] ?? -0.45, Math.max(0.25, d[1] ?? 1.0), d[2] ?? 0.4).normalize()
        if (cfg.direction.distanceToSquared(nextDir) > 1e-4) {
            cfg.direction.copy(nextDir)
            bakeChanged = true
        }
    } else if (opts.shadowAngle !== undefined) {
        const rad = (Number(opts.shadowAngle) * Math.PI) / 180
        const nextDir = new Vector3(Math.cos(rad) * 0.52, 1.0, Math.sin(rad) * 0.52).normalize()
        if (cfg.direction.distanceToSquared(nextDir) > 1e-4) {
            cfg.direction.copy(nextDir)
            bakeChanged = true
        }
    }

    ground.setReflectorResolution(profile.reflectorSize)
    ground.syncUniforms()
    if (bakeChanged) {
        ground.resetBake()
    }
    viewer.setDirty?.()
}

let _cachedBgKey = ''
let _cachedBgTex = null

function paintMicroGrain(ctx, width, height, alpha = 6) {
    const imgData = ctx.getImageData(0, 0, width, height)
    const d = imgData.data
    let seed = 1337
    for (let i = 0; i < d.length; i += 4) {
        seed = (seed * 16807) % 2147483647
        const n = ((seed & 255) - 128) * (alpha / 255)
        d[i] = Math.min(255, Math.max(0, d[i] + n))
        d[i + 1] = Math.min(255, Math.max(0, d[i + 1] + n))
        d[i + 2] = Math.min(255, Math.max(0, d[i + 2] + n))
    }
    ctx.putImageData(imgData, 0, 0)
}

export function updateSceneBackdrop(viewer, {
    bgColor = '#ffffff',
    bgType = 'solid',
    innerColor,
    outerColor,
    accentColor,
    customTexture = null,
    matteEnabled = true,
    matteScope = 'both',
    matteStrength = 0.85,
} = {}) {
    if (!viewer?.scene) return
    if (bgType === 'texture' && customTexture) {
        viewer.scene.background = customTexture
        viewer.setDirty?.()
        return
    }

    const isPureWhiteSolid = (!bgType || bgType === 'solid') && (bgColor || '#ffffff').toLowerCase() === '#ffffff' && (outerColor || bgColor || '#ffffff').toLowerCase() === '#ffffff'
    const applyBgGrain = !isPureWhiteSolid && Boolean(matteEnabled) && (matteScope === 'backdrop' || matteScope === 'both') && Number(matteStrength ?? 0.85) > 0.01
    const grainFactor = applyBgGrain ? Math.max(0, Math.min(2, Number(matteStrength ?? 0.85))) : 0

    if ((!bgType || bgType === 'solid') && !applyBgGrain) {
        viewer.scene.background = new Color(bgColor || '#ffffff')
        viewer.setDirty?.()
        return
    }

    const key = `${bgType}|${innerColor}|${outerColor}|${accentColor || ''}|${bgColor}|m${grainFactor.toFixed(2)}`
    if (key !== _cachedBgKey || !_cachedBgTex) {
        const size = 1024
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        if (ctx) {
            if (bgType === 'suede-spotlight') {
                const base = ctx.createRadialGradient(size * 0.72, size * 0.28, 30, size * 0.5, size * 0.5, size * 0.85)
                base.addColorStop(0, innerColor || '#1e6e7d')
                base.addColorStop(0.5, bgColor || '#0d3b46')
                base.addColorStop(1, outerColor || '#05161b')
                ctx.fillStyle = base
                ctx.fillRect(0, 0, size, size)

                ctx.save()
                ctx.translate(size * 0.75, size * 0.25)
                ctx.rotate(-0.55)
                const beam = ctx.createRadialGradient(0, 0, 10, 0, 0, size * 0.62)
                beam.addColorStop(0, 'rgba(255,255,255,0.20)')
                beam.addColorStop(0.45, 'rgba(255,255,255,0.06)')
                beam.addColorStop(1, 'rgba(255,255,255,0)')
                ctx.fillStyle = beam
                ctx.fillRect(-size, -size, size * 2, size * 2)
                ctx.restore()
                if (grainFactor > 0) paintMicroGrain(ctx, size, size, Math.round(9 * grainFactor))
            } else if (bgType === 'mirror-caustic') {
                const base = ctx.createRadialGradient(size * 0.5, size * 0.52, 20, size * 0.5, size * 0.5, size * 0.78)
                base.addColorStop(0, innerColor || '#265bd1')
                base.addColorStop(0.55, bgColor || '#0c276b')
                base.addColorStop(1, outerColor || '#040c24')
                ctx.fillStyle = base
                ctx.fillRect(0, 0, size, size)

                ctx.save()
                ctx.filter = 'blur(54px)'
                const glow = ctx.createRadialGradient(size * 0.5, size * 0.66, 15, size * 0.5, size * 0.66, size * 0.44)
                glow.addColorStop(0, accentColor || 'rgba(135, 190, 255, 0.45)')
                glow.addColorStop(0.6, 'rgba(37, 99, 235, 0.16)')
                glow.addColorStop(1, 'rgba(0, 0, 0, 0)')
                ctx.fillStyle = glow
                ctx.fillRect(0, 0, size, size)
                ctx.restore()
                if (grainFactor > 0) paintMicroGrain(ctx, size, size, Math.round(6 * grainFactor))
            } else if (bgType === 'obsidian-bokeh') {
                const base = ctx.createRadialGradient(size * 0.5, size * 0.44, 15, size * 0.5, size * 0.48, size * 0.80)
                base.addColorStop(0, '#5e4112')
                base.addColorStop(0.38, '#2b1c07')
                base.addColorStop(0.72, '#0e0903')
                base.addColorStop(1, outerColor || '#030201')
                ctx.fillStyle = base
                ctx.fillRect(0, 0, size, size)

                ctx.save()
                ctx.globalCompositeOperation = 'screen'
                const orbs = [
                    [0.24, 0.24, 150, 'rgba(218, 165, 65, 0.14)'],
                    [0.76, 0.28, 165, 'rgba(232, 180, 74, 0.13)'],
                    [0.50, 0.34, 240, 'rgba(205, 148, 48, 0.12)'],
                    [0.16, 0.58, 120, 'rgba(242, 193, 90, 0.10)'],
                    [0.84, 0.62, 130, 'rgba(224, 170, 66, 0.10)'],
                    [0.34, 0.18, 42, 'rgba(255, 224, 148, 0.14)'],
                    [0.64, 0.22, 36, 'rgba(255, 218, 136, 0.13)'],
                    [0.74, 0.42, 48, 'rgba(248, 206, 112, 0.11)'],
                ]
                for (const [ox, oy, r, col] of orbs) {
                    const g = ctx.createRadialGradient(size * ox, size * oy, 0, size * ox, size * oy, r)
                    g.addColorStop(0, col)
                    g.addColorStop(0.45, col.replace(/[\d.]+\)$/, '0.05)'))
                    g.addColorStop(1, 'rgba(0,0,0,0)')
                    ctx.fillStyle = g
                    ctx.beginPath()
                    ctx.arc(size * ox, size * oy, r, 0, Math.PI * 2)
                    ctx.fill()
                }
                ctx.restore()
                if (grainFactor > 0) paintMicroGrain(ctx, size, size, Math.round(6 * grainFactor))
            } else if (bgType === 'studio-window') {
                const baseGrad = ctx.createLinearGradient(0, 0, 0, size)
                baseGrad.addColorStop(0, '#cfd4db')
                baseGrad.addColorStop(0.55, '#eef0f3')
                baseGrad.addColorStop(1, '#c3c8d0')
                ctx.fillStyle = baseGrad
                ctx.fillRect(0, 0, size, size)
                ctx.save()
                ctx.filter = 'blur(34px)'
                ctx.fillStyle = 'rgba(255,255,255,0.88)'
                ctx.beginPath()
                ctx.moveTo(250, 80); ctx.lineTo(850, 28); ctx.lineTo(880, 520); ctx.lineTo(250, 560); ctx.closePath()
                ctx.fill()
                ctx.restore()
                if (grainFactor > 0) paintMicroGrain(ctx, size, size, Math.round(6 * grainFactor))
            } else {
                const c0 = innerColor || bgColor || '#ffffff'
                const c1 = outerColor || bgColor || '#d5d9e2'
                const grad = bgType === 'linear'
                    ? ctx.createLinearGradient(0, 0, 0, size)
                    : ctx.createRadialGradient(size * 0.5, size * 0.42, 30, size * 0.5, size * 0.5, size * 0.72)
                grad.addColorStop(0, c0)
                grad.addColorStop(1, c1)
                ctx.fillStyle = grad
                ctx.fillRect(0, 0, size, size)
                if (grainFactor > 0) paintMicroGrain(ctx, size, size, Math.round(7 * grainFactor))
            }
        }
        _cachedBgTex?.dispose?.()
        _cachedBgTex = new CanvasTexture(canvas)
        _cachedBgTex.colorSpace = SRGBColorSpace
        _cachedBgKey = key
    }
    viewer.scene.background = _cachedBgTex
    viewer.setDirty?.()
}

function tweenCamera(viewer, targetPos, targetLookAt, durationMs = 600) {
    if (!viewer?.camera || !viewer?.controls) return Promise.resolve()
    viewer._cameraAnimCancel?.()
    viewer._smoothZoom?.cancel?.()

    if (durationMs <= 16) {
        viewer.camera.position.copy(targetPos)
        viewer.controls.target.copy(targetLookAt)
        viewer.controls.update()
        enforceCameraNearFar(viewer)
        viewer.setDirty?.()
        return Promise.resolve()
    }

    return new Promise((resolve) => {
        let cancelled = false
        let rafId = 0
        const startPos = viewer.camera.position.clone()
        const startTarget = viewer.controls.target.clone()
        const startT = performance.now()

        const cancel = () => {
            cancelled = true
            if (rafId) cancelAnimationFrame(rafId)
            resolve()
        }
        viewer._cameraAnimCancel = cancel

        const tick = (now) => {
            if (cancelled || !viewer.camera || !viewer.controls) return
            const raw = Math.min(1, (now - startT) / durationMs)
            const t = 0.5 - 0.5 * Math.cos(Math.PI * raw)
            viewer.camera.position.lerpVectors(startPos, targetPos, t)
            viewer.controls.target.lerpVectors(startTarget, targetLookAt, t)
            viewer.controls.update()
            viewer.setDirty?.()
            if (raw < 1) {
                rafId = requestAnimationFrame(tick)
            } else {
                viewer._cameraAnimCancel = null
                enforceCameraNearFar(viewer)
                resolve()
            }
        }
        rafId = requestAnimationFrame(tick)
    })
}

export async function focusMeshById(viewer, uuid, durationMs = 550) {
    const target = findObjectByUuid(viewer, uuid)
    if (!target || !viewer?.camera) return false
    const box = new Box3().setFromObject(target)
    if (box.isEmpty()) return false
    const center = box.getCenter(new Vector3())
    const size = box.getSize(new Vector3())
    const radius = Math.max(size.length() * 0.5, 0.25)
    const dir = viewer.camera.position.clone().sub(center).normalize()
    if (dir.lengthSq() < 1e-6) dir.set(0.3, 0.5, 0.8).normalize()
    const fovRad = ((viewer.camera.fov || 25) * Math.PI) / 180
    const dist = Math.max(0.85, (radius / Math.tan(fovRad * 0.5)) * 2.15)
    await tweenCamera(viewer, center.clone().addScaledVector(dir, dist), center, durationMs)
    return true
}

export function updateCameraFov(viewer, fov = 28) {
    const cam = viewer?.camera
    if (!cam) return
    const nextFov = Math.max(12, Math.min(90, Number(fov) || 28))
    if (Math.abs((cam.fov ?? 25) - nextFov) > 0.05) {
        cam.fov = nextFov
        cam.updateProjectionMatrix()
        viewer.setDirty?.()
    }
}

export async function animateToCameraPreset(viewer, camViewPreset, durationMs = 700) {
    if (!viewer?.camera || !camViewPreset) return
    enforceCameraNearFar(viewer)

    if (camViewPreset.isViewObject && camViewPreset.position && camViewPreset.target) {
        const pos = new Vector3(...camViewPreset.position)
        const tgt = new Vector3(...camViewPreset.target)
        await tweenCamera(viewer, pos, tgt, durationMs)
        return
    }

    const bounds = viewer.scene?.getModelBounds?.()
    const center = bounds && !bounds.isEmpty() ? bounds.getCenter(new Vector3()) : new Vector3(0, 0, 0)
    const size = bounds && !bounds.isEmpty() ? bounds.getSize(new Vector3()) : new Vector3(2, 2, 2)
    const maxDim = Math.max(size.x, size.y, size.z, 0.5)

    const rawDir = camViewPreset.position || camViewPreset.pos || [0, 1.5, 4.5]
    const dir = new Vector3(rawDir[0], rawDir[1], rawDir[2])
    const distScale = camViewPreset.distanceMultiplier ?? 1.85
    if (dir.lengthSq() < 1e-6) dir.set(0, 0.5, 1)
    dir.normalize()

    const fovRad = ((viewer.camera.fov ?? 25) * Math.PI) / 180
    const fitDist = (maxDim * 0.5 / Math.tan(fovRad * 0.5)) * distScale
    const targetPos = center.clone().addScaledVector(dir, fitDist)
    await tweenCamera(viewer, targetPos, center, durationMs)
}

export async function resetCameraView(viewer, durationMs = 650, heroPosition = [0.35, 0.88, -0.92]) {
    if (!viewer) return
    const first = viewer._cameraViews?.[0]
    if (first?.isViewObject) {
        await animateToCameraPreset(viewer, first, durationMs)
        return
    }
    await animateToCameraPreset(viewer, { position: heroPosition || [0.35, 0.88, -0.92], distanceMultiplier: 1.75 }, durationMs)
}

function triggerBlobDownload(blobOrDataUrl, filename) {
    const isUrl = typeof blobOrDataUrl === 'string'
    const url = isUrl ? blobOrDataUrl : URL.createObjectURL(blobOrDataUrl)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    if (!isUrl) setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function loadImgElement(src) {
    return new Promise((resolve, reject) => {
        const img = new Image()
        img.crossOrigin = 'anonymous'
        img.onload = () => resolve(img)
        img.onerror = reject
        img.src = src
    })
}

async function compositeWatermarkOnDataUrl(dataUrl, watermark) {
    const [baseImg, wmImg] = await Promise.all([
        loadImgElement(dataUrl),
        loadImgElement(watermark.src),
    ])
    const w = baseImg.naturalWidth || baseImg.width || 1280
    const h = baseImg.naturalHeight || baseImg.height || 720
    const outCanvas = document.createElement('canvas')
    outCanvas.width = w
    outCanvas.height = h
    const ctx = outCanvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(baseImg, 0, 0, w, h)

    const targetH = Math.max(24, Math.round(h * (watermark.isCrest ? 0.088 : 0.048)))
    const ratio = (wmImg.naturalWidth || wmImg.width || 1) / Math.max(1, wmImg.naturalHeight || wmImg.height || 1)
    const targetW = Math.round(targetH * ratio)
    const padX = Math.max(18, Math.round(w * 0.022))
    const padY = Math.max(18, Math.round(h * 0.026))
    ctx.save()
    ctx.globalAlpha = watermark.opacity ?? 0.88
    ctx.drawImage(wmImg, padX, h - targetH - padY, targetW, targetH)
    ctx.restore()
    return new Promise((resolve) => outCanvas.toBlob((blob) => resolve(blob), watermark.mimeType || 'image/png'))
}

export async function exportSnapshot(viewer, {
    filename = `aurum-studio-3d-${Date.now()}.png`,
    progressiveFrames = 32,
    mimeType = 'image/png',
    watermark = null,
} = {}) {
    if (!viewer?.canvas) return false
    if (viewer.ground?.config?.bakedShadows && viewer.scene?.modelRoot) {
        const remaining = Math.min(progressiveFrames, Math.max(0, (viewer.ground.config.maxFrameNumber || 48) - viewer.ground.frameNumber))
        if (remaining > 0) viewer.ground.bakeStep(viewer.scene.modelRoot, remaining)
    }
    viewer.renderFrame?.(true)

    const rawDataUrl = viewer.canvas.toDataURL(mimeType)
    if (!rawDataUrl) return false

    const wantWatermark = Boolean(watermark?.enabled && watermark?.src)
    if (wantWatermark) {
        try {
            const stampedBlob = await compositeWatermarkOnDataUrl(rawDataUrl, { ...watermark, mimeType })
            if (stampedBlob) {
                triggerBlobDownload(stampedBlob, filename)
                return true
            }
        } catch (err) {
            console.warn('[Aurum Studio 3D] Watermark composite fallback to raw export:', err)
        }
    }

    triggerBlobDownload(rawDataUrl, filename)
    return true
}

export function applyRainbowDiamonds(viewer, {
    prefix = '',
    count = 24,
    loops = 1,
    colorHex = '#ff3b7f',
} = {}) {
    if (!viewer?.scene?.modelRoot) return false
    const diamonds = []
    viewer.scene.modelRoot.traverse((obj) => {
        if (!obj.isMesh || obj.userData?.isGroundMesh) return
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material
        if (!mat?.isDiamondMaterial) return
        if (prefix && !obj.name.toLowerCase().includes(prefix.toLowerCase())) return
        diamonds.push({ obj, mat })
    })
    if (diamonds.length === 0) return false

    const baseHsl = { h: 0, s: 0.9, l: 0.65 }
    new Color(colorHex).getHSL(baseHsl)
    const span = Math.max(1, Number(count) || diamonds.length)
    const lp = Number(loops) || 1

    diamonds.forEach(({ obj, mat }, idx) => {
        const cloned = mat.clone()
        const h = (baseHsl.h + (idx / span) * lp) % 1
        const c = new Color().setHSL(h, Math.max(0.55, baseHsl.s), Math.max(0.45, Math.min(0.75, baseHsl.l)))
        cloned.color = c
        cloned.boostFactors?.set?.(0.6 + c.r * 0.7, 0.6 + c.g * 0.7, 0.6 + c.b * 0.7)
        if (cloned.dmatParams) {
            cloned.dmatParams.absorptionFactor = 1.4
            cloned.dmatParams.boostFactors = {
                x: cloned.boostFactors.x,
                y: cloned.boostFactors.y,
                z: cloned.boostFactors.z,
            }
        }
        obj.material = cloned
        syncDiamondUniforms(cloned, obj)
    })

    viewer.setDirty?.()
    return true
}

export function extractModelConfigurators(viewer) {
    if (!viewer) return { materialVariations: [], switchVariations: [], cameraViews: [] }
    return {
        materialVariations: (viewer._materialConfigurators || []).map((v) => ({
            uuid: v.uuid,
            title: v.title || v.uuid,
            selectedIndex: v.selectedIndex ?? 0,
            preview: v.preview || 'color',
            items: (v.materials || []).map((m, idx) => ({
                uuid: m.uuid,
                name: m.name || `Option ${idx + 1}`,
                color: m.color?.getHexString ? `#${m.color.getHexString()}` : '#e5e7eb',
            })),
            _raw: v,
        })),
        switchVariations: viewer._switchNodes || [],
        cameraViews: (viewer._cameraViews || []).map((cv, idx) => ({
            uuid: cv.uuid || `cam-${idx}`,
            name: cv.name || `View ${idx + 1}`,
            _raw: cv,
        })),
    }
}

export function countConfigurableSceneMaterials(viewer) {
    if (!viewer?.scene?.modelRoot) return 0
    const seen = new Set()
    viewer.scene.modelRoot.traverse((obj) => {
        if (!obj.isMesh || obj.userData?.isGroundMesh || obj.name === 'Ground Plane') return
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material
        if (mat?.uuid && !seen.has(mat.uuid)) seen.add(mat.uuid)
    })
    return seen.size
}

export async function createDefaultMaterialConfigurator(viewer) {
    if (!viewer?.scene?.modelRoot) return null
    const uniqueMats = new Map()
    viewer.scene.modelRoot.traverse((obj) => {
        if (!obj.isMesh || obj.userData?.isGroundMesh || obj.name === 'Ground Plane') return
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material
        if (!mat) return
        if (!uniqueMats.has(mat.uuid)) {
            uniqueMats.set(mat.uuid, { mat, isGem: Boolean(mat.isDiamondMaterial), meshes: [] })
        }
        uniqueMats.get(mat.uuid).meshes.push(obj)
    })

    if (uniqueMats.size === 0) return extractModelConfigurators(viewer)

    const metalSpecs = [
        { name: '18K Yellow Gold', hex: '#e2b659', roughness: 0.04 },
        { name: '18K White Gold', hex: '#d4d5d8', roughness: 0.03 },
        { name: '18K Rose Gold', hex: '#dfa088', roughness: 0.04 },
        { name: 'Platinum 950', hex: '#e6e7eb', roughness: 0.02 },
    ]
    const gemSpecs = [
        { name: 'Diamond', hex: '#fcfcfc', ior: 2.417, absorption: 1.0, boost: [DEFAULT_DIAMOND_BOOST.x, DEFAULT_DIAMOND_BOOST.y, DEFAULT_DIAMOND_BOOST.z] },
        { name: 'Ruby', hex: '#e14276', ior: 1.77, absorption: 1.6, boost: [1.3, 0.16, 0.9] },
        { name: 'Sapphire', hex: '#1e45d4', ior: 1.77, absorption: 1.8, boost: [0.12, 0.42, 1.45] },
        { name: 'Emerald', hex: '#09e09d', ior: 1.58, absorption: 1.6, boost: [-0.3, 1.0, 1.0] },
    ]

    viewer._materialConfigurators = viewer._materialConfigurators || []
    for (const { mat, isGem, meshes } of uniqueMats.values()) {
        if (viewer._materialConfigurators.some((v) => v.uuid === mat.uuid)) continue
        const materials = (isGem ? gemSpecs : metalSpecs).map((sp) => {
            const clone = mat.clone()
            clone.name = sp.name
            clone.color = new Color(sp.hex)
            if (isGem && clone.isDiamondMaterial && clone.dmatParams) {
                clone.dmatParams.refractiveIndex = sp.ior
                clone.dmatParams.absorptionFactor = sp.absorption
                clone.dmatParams.boostFactors = { x: sp.boost[0], y: sp.boost[1], z: sp.boost[2] }
                clone.boostFactors?.set?.(sp.boost[0], sp.boost[1], sp.boost[2])
                syncDiamondUniforms(clone)
            } else if (!isGem) {
                if ('metalness' in clone) clone.metalness = 1.0
                if ('roughness' in clone) clone.roughness = sp.roughness
                clone.needsUpdate = true
            }
            return clone
        })
        viewer._materialConfigurators.push({
            uuid: mat.uuid,
            title: mat.name || (isGem ? 'Gemstones' : 'Precious Metal'),
            preview: 'color',
            selectedIndex: 0,
            materials,
            meshes,
        })
    }

    viewer.setDirty?.()
    return extractModelConfigurators(viewer)
}

export function buildSceneHierarchy(viewer) {
    const root = viewer?.scene?.modelRoot
    if (!root) return []

    const walk = (node, depth = 0) => {
        if (!node || node.userData?.isGroundMesh || node.name === 'Ground Plane') return null
        const mat = node.isMesh ? (Array.isArray(node.material) ? node.material[0] : node.material) : null
        const children = (node.children || []).map((c) => walk(c, depth + 1)).filter(Boolean)

        return {
            uuid: node.uuid,
            name: node.name || (node.isMesh ? 'Mesh' : node.type || 'Group'),
            isMesh: Boolean(node.isMesh),
            visible: node.visible !== false,
            castShadow: Boolean(node.castShadow),
            receiveShadow: Boolean(node.receiveShadow),
            frustumCulled: node.frustumCulled !== false,
            renderOrder: node.renderOrder || 0,
            isDiamondMaterial: Boolean(mat?.isDiamondMaterial),
            materialName: mat?.name || '',
            depth,
            position: node.position ? [node.position.x, node.position.y, node.position.z] : [0, 0, 0],
            rotation: node.rotation ? [node.rotation.x, node.rotation.y, node.rotation.z] : [0, 0, 0],
            scale: node.scale ? [node.scale.x, node.scale.y, node.scale.z] : [1, 1, 1],
            parentUuid: node.parent?.uuid || null,
            children,
        }
    }

    return (root.children || []).map((c) => walk(c, 0)).filter(Boolean)
}

export function findObjectByUuid(viewer, uuid) {
    if (!viewer?.scene?.modelRoot || !uuid) return null
    let found = null
    viewer.scene.modelRoot.traverse((obj) => {
        if (!found && obj.uuid === uuid) found = obj
    })
    return found
}

export function updateNodeProperties(viewer, uuid, patch = {}) {
    const obj = findObjectByUuid(viewer, uuid)
    if (!obj) return null
    if (patch.name !== undefined) obj.name = String(patch.name)
    if (patch.visible !== undefined) obj.visible = Boolean(patch.visible)
    if (patch.castShadow !== undefined) obj.castShadow = Boolean(patch.castShadow)
    if (patch.receiveShadow !== undefined) obj.receiveShadow = Boolean(patch.receiveShadow)
    if (patch.frustumCulled !== undefined) obj.frustumCulled = Boolean(patch.frustumCulled)
    if (patch.renderOrder !== undefined) obj.renderOrder = Number(patch.renderOrder) || 0
    if (Array.isArray(patch.position) && obj.position?.set) {
        obj.position.set(Number(patch.position[0]) || 0, Number(patch.position[1]) || 0, Number(patch.position[2]) || 0)
    }
    if (Array.isArray(patch.rotation) && obj.rotation?.set) {
        obj.rotation.set(Number(patch.rotation[0]) || 0, Number(patch.rotation[1]) || 0, Number(patch.rotation[2]) || 0)
    }
    if (Array.isArray(patch.scale) && obj.scale?.set) {
        obj.scale.set(Number(patch.scale[0]) || 1, Number(patch.scale[1]) || 1, Number(patch.scale[2]) || 1)
    }
    obj.updateMatrixWorld?.(true)
    viewer.ground?.resetBake?.()
    viewer.setDirty?.()
    return obj
}

export function autoScaleObjectToRadius(viewer, uuid, radius = 1.0) {
    const obj = findObjectByUuid(viewer, uuid)
    if (!obj) return false
    const box = new Box3().setFromObject(obj)
    const size = box.getSize(new Vector3())
    const maxDim = Math.max(size.x, size.y, size.z, 1e-4)
    const factor = (Number(radius) * 2) / maxDim
    obj.scale.multiplyScalar(factor)
    obj.updateMatrixWorld?.(true)
    viewer.ground?.resetBake?.()
    viewer.setDirty?.()
    return true
}

export function applyPivotAction(viewer, uuid, action = 'center') {
    const obj = findObjectByUuid(viewer, uuid)
    if (!obj) return false
    obj.updateMatrixWorld?.(true)
    const box = new Box3().setFromObject(obj)
    if (box.isEmpty()) return false
    const targetWorld = box.getCenter(new Vector3())
    if (action === 'bottom') targetWorld.y = box.min.y
    else if (action === 'origin') targetWorld.set(0, 0, 0)

    const deltaWorld = targetWorld.clone().sub(obj.getWorldPosition(new Vector3()))
    if (obj.isMesh && obj.geometry?.isBufferGeometry) {
        const localDelta = obj.worldToLocal(targetWorld.clone())
        obj.geometry.translate(-localDelta.x, -localDelta.y, -localDelta.z)
        obj.position.add(deltaWorld)
    } else if (obj.children?.length > 0) {
        obj.children.forEach((c) => {
            c.position.sub(deltaWorld)
        })
        obj.position.add(deltaWorld)
    }
    obj.updateMatrixWorld?.(true)
    viewer.setDirty?.()
    return true
}

export function setupTransformControls(viewer, onTransformChange) {
    const camObj = viewer?.camera
    const canvas = viewer?.canvas
    if (!viewer || !camObj || !canvas) return null

    const controls = new TransformControls(camObj, canvas)
    controls.size = 0.85
    const helper = controls.getHelper()
    helper.visible = false
    helper.userData.isWidget = true
    viewer.scene.add(helper)

    const onDragChanged = (e) => {
        const dragging = Boolean(e?.value)
        if (viewer.controls) viewer.controls.enabled = !dragging
        viewer.__aurumGizmoDragging = dragging
        if (viewer.ground) viewer.ground.draggingTransform = dragging
        if (!dragging) {
            viewer.__aurumGizmoDragEndTime = performance.now()
            viewer.ground?.resetBake?.()
        }
        viewer.setDirty?.()
    }
    const onObjChanged = () => {
        if (controls.object) {
            controls.object.updateMatrixWorld(true)
            onTransformChange?.(controls.object)
        }
        viewer.setDirty?.()
    }

    controls.addEventListener('dragging-changed', onDragChanged)
    controls.addEventListener('objectChange', onObjChanged)

    return {
        controls,
        attach(obj, enabled = true) {
            if (!obj) {
                controls.detach()
                helper.visible = false
                controls.enabled = false
            } else {
                controls.attach(obj)
                const on = Boolean(enabled)
                helper.visible = on
                controls.enabled = on
            }
            viewer.setDirty?.()
        },
        setMode(mode = 'translate') {
            controls.setMode(mode)
        },
        setSpace(space = 'local') {
            controls.setSpace(space)
        },
        setEnabled(enabled) {
            const on = Boolean(enabled)
            controls.enabled = on
            helper.visible = on && Boolean(controls.object)
            if (!on) controls.detach()
            viewer.setDirty?.()
        },
        dispose() {
            controls.removeEventListener('dragging-changed', onDragChanged)
            controls.removeEventListener('objectChange', onObjChanged)
            controls.detach()
            viewer.scene.remove(helper)
            controls.disconnect?.()
            helper.traverse?.((child) => {
                child.geometry?.dispose?.()
                if (Array.isArray(child.material)) child.material.forEach((m) => m?.dispose?.())
                else child.material?.dispose?.()
            })
        },
    }
}

export async function exportSceneGlb(viewer, { name = `aurum-scene-${Date.now()}` } = {}) {
    if (!viewer?.scene?.modelRoot) return false
    try {
        const exporter = new GLTFExporter()
        const clone = viewer.scene.modelRoot.clone(true)
        clone.traverse((obj) => {
            if (obj.isMesh && obj.material?.isDiamondMaterial) {
                const col = obj.material.uniforms?.color?.value || new Color(0xffffff)
                const ior = obj.material.dmatParams?.refractiveIndex || 2.417
                obj.material = new MeshPhysicalMaterial({
                    name: obj.material.name || 'Diamond',
                    color: col.clone(),
                    roughness: 0.02,
                    metalness: 0.0,
                    transmission: 0.92,
                    ior,
                    thickness: 0.6,
                })
            }
        })

        const ab = await new Promise((resolve, reject) => {
            exporter.parse(clone, resolve, reject, { binary: true })
        })
        const blob = new Blob([ab], { type: 'model/gltf-binary' })
        triggerBlobDownload(blob, `${name}.glb`)
        return true
    } catch (err) {
        console.error('[AurumStudio] GLB export failed:', err)
        return false
    }
}

export async function record360Turntable(viewer, { durationMs = 4000, ccw = false, angleRad = Math.PI * 2 } = {}) {
    if (!viewer?.canvas || !viewer?.camera || !viewer?.controls || typeof MediaRecorder === 'undefined') return false
    try {
        const stream = viewer.canvas.captureStream(30)
        const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm'
        const recorder = new MediaRecorder(stream, { mimeType })
        const chunks = []
        recorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) chunks.push(e.data)
        }

        const startOffset = viewer.camera.position.clone().sub(viewer.controls.target)
        const target = viewer.controls.target.clone()
        const dirSign = ccw ? -1 : 1
        const startTime = performance.now()
        recorder.start(100)

        await new Promise((resolve) => {
            const step = (now) => {
                const t = Math.min(1, (now - startTime) / Math.max(400, durationMs))
                const rot = t * angleRad * dirSign
                const cos = Math.cos(rot)
                const sin = Math.sin(rot)
                viewer.camera.position.set(
                    target.x + startOffset.x * cos - startOffset.z * sin,
                    target.y + startOffset.y,
                    target.z + startOffset.x * sin + startOffset.z * cos
                )
                viewer.controls.update()
                viewer.renderFrame?.(false)
                if (t < 1) {
                    requestAnimationFrame(step)
                } else {
                    viewer.camera.position.copy(target).add(startOffset)
                    viewer.controls.update()
                    resolve()
                }
            }
            requestAnimationFrame(step)
        })

        const blob = await new Promise((resolve) => {
            recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }))
            recorder.stop()
        })
        triggerBlobDownload(blob, `aurum-360-${Date.now()}.webm`)
        return true
    } catch (err) {
        console.error('[AurumStudio] 360 recording failed:', err)
        return false
    }
}

export async function engraveTextOnMesh(viewer, mesh, textOpts = {}) {
    if (!viewer || !mesh?.isMesh) return false
    try {
        const w = Number(textOpts.width) || 1024
        const h = Number(textOpts.height) || 512
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (ctx) {
            ctx.clearRect(0, 0, w, h)
            ctx.fillStyle = textOpts.textColor || '#5c4d32'
            ctx.font = `italic ${Number(textOpts.fontSize) || 56}px ${textOpts.fontFamily || 'Georgia, serif'}`
            ctx.textAlign = 'center'
            ctx.textBaseline = 'middle'
            ctx.fillText(textOpts.text || 'Aurum Studio', w * 0.5 + (Number(textOpts.xOffset) || 0), h * 0.5 + (Number(textOpts.yOffset) || 0))
        }
        const tex = new CanvasTexture(canvas)
        tex.colorSpace = SRGBColorSpace
        const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
        if (mat && !mat.isDiamondMaterial) {
            if (textOpts.applyToBumpMap ?? true) {
                mat.bumpMap = tex
                mat.bumpScale = 0.012
            }
            if (textOpts.applyToMap ?? true) {
                mat.map = tex
            }
            mat.needsUpdate = true
        }
        viewer.setDirty?.()
        return true
    } catch (err) {
        console.error('[AurumStudio] Engraving failed:', err)
        return false
    }
}

export async function addCurrentCameraView(viewer, name = '') {
    if (!viewer?.camera || !viewer?.controls) return []
    viewer._cameraViews = viewer._cameraViews || []
    const view = {
        uuid: `cam-view-${Date.now()}`,
        name: name || `View ${viewer._cameraViews.length + 1}`,
        isViewObject: true,
        position: viewer.camera.position.toArray(),
        target: viewer.controls.target.toArray(),
    }
    viewer._cameraViews.push(view)
    return viewer._cameraViews
}

export function deleteCameraView(viewer, viewObj) {
    if (!viewer?._cameraViews || !viewObj) return viewer?._cameraViews || []
    const id = viewObj.uuid || viewObj._raw?.uuid || viewObj.name
    viewer._cameraViews = viewer._cameraViews.filter((v) => v !== viewObj && v.uuid !== id && v !== viewObj._raw)
    return viewer._cameraViews
}

export function getGltfAnimations(viewer) {
    const clips = viewer?.animations || []
    return clips.map((clip, i) => ({
        name: clip?.name || `Animation ${i + 1}`,
        duration: clip?.duration ?? 0,
        index: i,
    }))
}

export function controlGltfAnimation(viewer, action, payload) {
    const mixer = viewer?.mixer
    const clips = viewer?.animations || []
    if (!mixer || clips.length === 0) return false
    viewer._actions = viewer._actions || new Map()
    const clip = typeof payload === 'number' ? clips[payload] : clips[0]
    if (!clip) return false
    let act = viewer._actions.get(clip.name)
    if (!act) {
        act = mixer.clipAction(clip)
        viewer._actions.set(clip.name, act)
    }
    if (action === 'play') {
        act.paused = false
        act.play()
    } else if (action === 'pause') {
        act.paused = true
    } else if (action === 'stop') {
        act.stop()
    } else if (action === 'reset') {
        mixer.stopAllAction()
    }
    viewer.setDirty?.()
    return true
}

export function listActivePlugins(viewer) {
    if (!viewer?.post) return []
    const s = viewer.post.state
    return [
        { key: 'bloom', label: 'Unreal Bloom', enabled: Boolean(s.bloom.enabled), toggleable: true },
        { key: 'tonemap', label: 'Filmic Tonemap', enabled: Boolean(s.tonemap.enabled), toggleable: true },
        { key: 'ground', label: 'Studio Ground & Shadow', enabled: Boolean(viewer.ground?.config?.visible), toggleable: true },
        { key: 'outline', label: 'Selection Outline', enabled: true, toggleable: false },
        { key: 'refraction', label: 'Gem Inclusions Atlas', enabled: true, toggleable: false },
    ]
}

export function togglePluginEnabled(viewer, key, enabled) {
    if (!viewer?.post) return false
    if (key === 'bloom') viewer.post.state.bloom.enabled = Boolean(enabled)
    else if (key === 'tonemap') viewer.post.state.tonemap.enabled = Boolean(enabled)
    else if (key === 'ground' && viewer.ground) viewer.ground.config.visible = Boolean(enabled)
    viewer.post.syncUniforms()
    viewer.ground?.syncUniforms?.()
    viewer.setDirty?.()
    return true
}

export function createHandPlaceholderTexture() {
    const canvas = document.createElement('canvas')
    canvas.width = 900
    canvas.height = 1100
    const ctx = canvas.getContext('2d')
    if (ctx) {
        const bg = ctx.createLinearGradient(0, 0, 900, 1100)
        bg.addColorStop(0, '#f4f1ed')
        bg.addColorStop(1, '#ddd6ce')
        ctx.fillStyle = bg
        ctx.fillRect(0, 0, 900, 1100)

        const rad = ctx.createRadialGradient(450, 480, 120, 450, 550, 620)
        rad.addColorStop(0, 'rgba(255,255,255,0.55)')
        rad.addColorStop(1, 'rgba(180,170,160,0.28)')
        ctx.fillStyle = rad
        ctx.fillRect(0, 0, 900, 1100)

        const skin = ctx.createLinearGradient(260, 180, 660, 1080)
        skin.addColorStop(0, '#eec6ad')
        skin.addColorStop(0.55, '#dfb094')
        skin.addColorStop(1, '#c89578')
        ctx.save()
        ctx.shadowColor = 'rgba(65,42,28,0.22)'
        ctx.shadowBlur = 32
        ctx.shadowOffsetX = 12
        ctx.shadowOffsetY = 18
        ctx.fillStyle = skin
        ctx.beginPath()
        ctx.moveTo(315, 1100)
        ctx.lineTo(315, 760)
        ctx.quadraticCurveTo(275, 650, 225, 575)
        ctx.quadraticCurveTo(185, 420, 200, 320)
        ctx.arc(225, 320, 25, Math.PI, 0, false)
        ctx.quadraticCurveTo(260, 410, 290, 505)
        ctx.quadraticCurveTo(300, 310, 315, 205)
        ctx.arc(348, 205, 33, Math.PI, 0, false)
        ctx.quadraticCurveTo(380, 315, 392, 475)
        ctx.quadraticCurveTo(405, 270, 422, 155)
        ctx.arc(458, 155, 36, Math.PI, 0, false)
        ctx.quadraticCurveTo(494, 285, 504, 480)
        ctx.quadraticCurveTo(525, 300, 548, 220)
        ctx.arc(580, 220, 32, Math.PI, 0, false)
        ctx.quadraticCurveTo(605, 360, 595, 560)
        ctx.quadraticCurveTo(665, 515, 730, 455)
        ctx.arc(755, 475, 28, -Math.PI * 0.65, Math.PI * 0.45, false)
        ctx.quadraticCurveTo(690, 620, 600, 770)
        ctx.lineTo(595, 1100)
        ctx.closePath()
        ctx.fill()
        ctx.restore()

        ctx.fillStyle = 'rgba(255,244,236,0.24)'
        for (const [fx, fy, fw, fh] of [[225, 360, 18, 75], [348, 295, 24, 110], [458, 255, 26, 120], [578, 300, 22, 95]]) {
            ctx.beginPath()
            ctx.ellipse(fx, fy, fw * 0.55, fh, 0, 0, Math.PI * 2)
            ctx.fill()
        }
    }
    const tex = new CanvasTexture(canvas)
    tex.colorSpace = SRGBColorSpace
    return tex
}

export function loadImageFileAsTexture(fileOrUrl) {
    return new Promise((resolve, reject) => {
        const loader = new TextureLoader()
        const url = typeof fileOrUrl === 'string' ? fileOrUrl : URL.createObjectURL(fileOrUrl)
        loader.load(
            url,
            (tex) => {
                tex.colorSpace = SRGBColorSpace
                resolve({ texture: tex, objectUrl: typeof fileOrUrl === 'string' ? null : url })
            },
            undefined,
            (err) => reject(err)
        )
    })
}

export function createVideoTextureFromStream(videoEl) {
    const tex = new VideoTexture(videoEl)
    tex.colorSpace = SRGBColorSpace
    return tex
}
