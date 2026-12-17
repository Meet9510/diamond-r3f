/**
 * PluginManager.js — Aurum Studio 3D Core Plugin Orchestration
 *
 * Verified plugin APIs exported by `@aurum/render-core`:
 * - TonemapPlugin (`wS`): `enabled`, `exposure`, `saturation`, `contrast`, `toneMapping`, `config.tonemapBackground`, `config.clipBackground`
 * - BloomPlugin (`FS`): `enabled`, `pass.passObject` (`intensity`, `threshold`, `softThreshold`, `radius`, `power`, `bloomIterations`)
 * - SSAOPlugin (`BS`): `enabled`, `passes.ssao.passObject.parameters` (`intensity`, `occlusionWorldRadius`, `bias`, `falloff`, `useSmallScaleAO`, `intensitySmallAO`)
 * - SSRPlugin (`lC`): `enabled`, `passes.ssr.passObject` (`intensity`, `power`, `objectRadius`, `autoRadius`, `tolerance`, `stepCount`)
 * - SSBevelPlugin (`mD`) + NormalBufferPlugin (`XM`): `enabled`, `pass.passObject.sceneBevel`, `pass.passObject.sceneBevelRadius`
 * - SSContactShadows (`xC`): `enabled`, `intensity`, `radius`, `tolerance`, `stepCount`
 * - GroundPlugin (`$U`): `enabled`/`visible`, `bakedShadows`, `groundReflection`, `physicalReflections`, `autoFrustumSize`, `autoBakeShadows`, `tonemapGround`, `limitCameraAboveGround`, `size`, `yOffset`, `bakeShadows()`, `refreshOptions()`
 * - TemporalAAPlugin (`eD`), ProgressivePlugin (`XS`)
 * - CameraViewPlugin (`SI`) & CameraView (`EI`)
 * - CanvasSnipperPlugin (`xX`) + FileTransferPlugin (`F$`)
 * - RainbowDiamondPlugin (`Z1`), MaterialConfiguratorPlugin (`UU`), SwitchNodePlugin (`kU`)
 */
import {
    ACESFilmicToneMapping,
    AgXToneMapping,
    AssetExporterPlugin,
    Box3,
    CameraView,
    CanvasRecorderPlugin,
    CanvasTexture,
    CineonToneMapping,
    Color,
    DiamondMaterial,
    FrontSide,
    GLTFAnimationPlugin,
    GLTFDracoExportPlugin,
    LinearToneMapping,
    MaterialConfiguratorPlugin,
    NeutralToneMapping,
    PCFSoftShadowMap,
    ReinhardToneMapping,
    SimpleTextPlugin,
    SRGBColorSpace,
    SwitchNodePlugin,
    TextureLoader,
    TransformControls2,
    Vector3,
    VideoTexture,
    pivotToBBoxCenter,
    pivotToPoint,
} from '@aurum/render-core'

export const TONE_MAPPING_MODES = {
    aces: ACESFilmicToneMapping,
    agx: AgXToneMapping,
    neutral: NeutralToneMapping,
    linear: LinearToneMapping,
    reinhard: ReinhardToneMapping,
    cineon: CineonToneMapping,
}

export function installSmoothBackgroundTonemap(viewer) {
    const tonemap = viewer?.getPluginByType?.('Tonemap')
    const ext = tonemap?._extension
    if (!ext || ext.__aurumSmoothBgPatched || typeof ext.parsFragmentSnippet !== 'function') return

    ext.__aurumSmoothBgPatched = true
    const origPars = ext.parsFragmentSnippet.bind(ext)
    ext.parsFragmentSnippet = function (...args) {
        let glsl = origPars(...args)
        if (!glsl || !glsl.includes('ToneMapping')) return glsl

        // Eliminate binary transparentCol.a < 0.001 tonemap discontinuity on background (depth > 0.99)
        // so soft ground shadows & mirror edges blend seamlessly without #E7E7E7 / pale puddles
        glsl = glsl.replace(
            'vec4 outColor=opacity*color;',
            'vec4 outColor=opacity*color;\nfloat _aurumTmBlend=1.0;'
        )
        glsl = glsl.replace(
            'bool isBackground=depth>0.99&&transparentCol.a<0.001;if(isBackground)doTonemap=false;',
            'bool isBackground=depth>0.99&&transparentCol.a<0.001;\n' +
            '#if TRANSPARENT_BACKGROUND > 0\n' +
            'if(isBackground)doTonemap=false;\n' +
            '#else\n' +
            'if(depth>0.99){_aurumTmBlend=smoothstep(0.0,0.55,transparentCol.a);if(_aurumTmBlend<=0.0001)doTonemap=false;}\n' +
            '#endif'
        )
        glsl = glsl.replace(
            'outColor.rgb=toneMapping(outColor.rgb);outColor.rgb=TonemappingContrast(outColor.rgb);outColor.rgb=TonemappingSaturation(outColor.rgb);',
            'vec3 _aurumRawRgb=outColor.rgb;\n' +
            'vec3 _aurumTmRgb=toneMapping(_aurumRawRgb);\n' +
            '_aurumTmRgb=TonemappingContrast(_aurumTmRgb);\n' +
            '_aurumTmRgb=TonemappingSaturation(_aurumTmRgb);\n' +
            'outColor.rgb=mix(_aurumRawRgb,_aurumTmRgb,_aurumTmBlend);'
        )
        return glsl
    }
    ext.setDirty?.()
    const combinedPost = viewer.getPluginByType?.('CombinedPostPlugin')
    if (combinedPost?.pass?.passObject?.material) {
        combinedPost.pass.passObject.material.needsUpdate = true
    }
    combinedPost?.setDirty?.()
    viewer.renderer?.refreshPipeline?.()
}

import {
    QUALITY_TIERS,
    isCompactViewport,
    getDefaultQualityTier,
    getDeviceQualityProfile,
} from './qualityProfiles'
export {
    QUALITY_TIERS,
    isCompactViewport,
    getDefaultQualityTier,
    getDeviceQualityProfile,
}

export function enforceCameraNearFar(viewer, { near = 0.12, far = 120 } = {}) {
    const cam = viewer?.scene?.activeCamera
    if (!cam) return
    const camObj = cam.cameraObject || cam
    let changed = false
    if (camObj) {
        camObj.userData = camObj.userData || {}
        if (camObj.userData.autoNearFar !== false) {
            camObj.userData.autoNearFar = false
            changed = true
        }
        if (camObj.userData.minNearPlane !== near) {
            camObj.userData.minNearPlane = near
            changed = true
        }
        if (camObj.userData.maxFarPlane !== far) {
            camObj.userData.maxFarPlane = far
            changed = true
        }
        if (Math.abs((camObj.near ?? 0) - near) > 1e-4 || Math.abs((camObj.far ?? 0) - far) > 1e-2) {
            camObj.near = near
            camObj.far = far
            camObj.updateProjectionMatrix?.()
            changed = true
        }
    }
    if (typeof cam.setNearFar === 'function' && changed) {
        cam.setNearFar(near, far)
    }
}

export function applyGpuOptimizations(viewer, maxFrames = null, qualityTier = null) {
    if (!viewer) return

    installSmoothBackgroundTonemap(viewer)
    enforceCameraNearFar(viewer)

    const profile = getDeviceQualityProfile(qualityTier)
    const resolvedFrames = maxFrames != null ? Math.min(Number(maxFrames) || 36, profile.maxProgressiveFrames) : profile.maxProgressiveFrames

    const progressive = viewer.getPluginByType?.('Progressive')
    if (progressive) {
        progressive.enabled = true
        progressive.jitter = true
        progressive.maxFrameCount = resolvedFrames
    }

    const taa = viewer.getPluginByType?.('TAA')
    if (taa && taa.enabled) {
        // Keep TAA off by default so Progressive SSAA stays crisp without frame-resize flickers
        taa.enabled = false
        taa.stableNoise = false
    }

    const bloom = viewer.getPluginByType?.('Bloom')
    if (bloom?.pass?.passObject) {
        bloom.pass.passObject.bloomIterations = profile.bloomIterations
    }

    const ssao = viewer.getPluginByType?.('SSAO')
    if (ssao && !profile.ssaoAllowed && ssao.enabled) {
        ssao.enabled = false
    }

    const ssr = viewer.getPluginByType?.('SSReflection')
    if (ssr && !profile.ssrAllowed && ssr.enabled) {
        ssr.enabled = false
    }

    const ground = viewer.getPluginByType?.('Ground')
    const rt = ground?.mesh?._renderTarget || ground?.mesh?.modelObject?._renderTarget
    if (rt && typeof rt.setSize === 'function' && (rt.width !== profile.reflectorSize || rt.height !== profile.reflectorSize)) {
        rt.setSize(profile.reflectorSize, profile.reflectorSize)
        const refMesh = ground?.mesh?.modelObject || ground?.mesh
        if (refMesh) refMesh.reflectionTargetNeedsUpdate = true
    }
    if (ground?.shadowBaker) {
        ground.shadowBaker.maxFrameNumber = profile.shadowMaxFrames
    }

    const frameFade = viewer.getPluginByType?.('FrameFade')
    if (frameFade) {
        frameFade.isEditor = true
        frameFade.enabled = false
        frameFade.stopTransition?.()
    }

    const renderer = viewer.renderer
    let resized = false
    if (renderer && Math.abs((renderer.displayCanvasScaling || 1) - profile.baseDpr) > 0.01) {
        renderer.displayCanvasScaling = profile.baseDpr
        resized = true
    }
    if (resized) {
        // Render immediately after explicit quality tier change so composer targets never linger blank/black
        viewer.setDirty?.()
        viewer.renderer?.render?.()
    }
}

export function updateProgressive(viewer, { enabled = true, maxFrameCount = 36, jitter = true, qualityTier = null } = {}) {
    const progressive = viewer?.getPluginByType?.('Progressive')
    if (!progressive) return
    const profile = getDeviceQualityProfile(qualityTier)
    const targetFrames = Math.max(4, Math.min(profile.maxProgressiveFrames, Math.round(maxFrameCount)))
    const wantEnabled = Boolean(enabled)
    const wantJitter = Boolean(jitter)
    if (
        progressive.enabled === wantEnabled &&
        progressive.jitter === wantJitter &&
        progressive.maxFrameCount === targetFrames
    ) return
    progressive.enabled = wantEnabled
    progressive.jitter = wantJitter
    progressive.maxFrameCount = targetFrames
    viewer.setDirty?.()
}

export function updateTemporalAA(viewer, enabled = true) {
    const taa = viewer?.getPluginByType?.('TAA')
    if (!taa) return
    const want = Boolean(enabled)
    if (taa.enabled === want) return
    taa.enabled = want
    taa.setDirty?.()
    viewer.setDirty?.()
}

export function updateTonemap(viewer, opts = {}) {
    const plugin = viewer?.getPluginByType?.('Tonemap')
    if (!plugin) return

    let changed = false
    if (opts.enabled !== undefined && plugin.enabled !== Boolean(opts.enabled)) {
        plugin.enabled = Boolean(opts.enabled)
        changed = true
    }
    if (opts.exposure !== undefined && Math.abs((plugin.exposure ?? 1) - Number(opts.exposure)) > 1e-4) {
        plugin.exposure = Number(opts.exposure)
        changed = true
    }
    if (opts.saturation !== undefined && Math.abs((plugin.saturation ?? 1) - Number(opts.saturation)) > 1e-4) {
        plugin.saturation = Number(opts.saturation)
        changed = true
    }
    if (opts.contrast !== undefined && Math.abs((plugin.contrast ?? 1) - Number(opts.contrast)) > 1e-4) {
        plugin.contrast = Number(opts.contrast)
        changed = true
    }
    if (opts.toneMapping !== undefined) {
        const mode = typeof opts.toneMapping === 'string'
            ? (TONE_MAPPING_MODES[opts.toneMapping] ?? ACESFilmicToneMapping)
            : opts.toneMapping
        if (plugin.toneMapping !== mode) {
            plugin.toneMapping = mode
            changed = true
        }
    }
    let cfgChanged = false
    if (plugin.config) {
        if (opts.tonemapBackground !== undefined && Boolean(plugin.config.tonemapBackground) !== Boolean(opts.tonemapBackground)) {
            plugin.config.tonemapBackground = Boolean(opts.tonemapBackground)
            cfgChanged = true
        }
        if (opts.clipBackground !== undefined && Boolean(plugin.config.clipBackground) !== Boolean(opts.clipBackground)) {
            plugin.config.clipBackground = Boolean(opts.clipBackground)
            cfgChanged = true
        }
        if (cfgChanged) plugin.config.setDirty?.()
    }
    if (changed || cfgChanged) viewer.setDirty?.()
}

export function updateBloom(viewer, opts = {}) {
    const plugin = viewer?.getPluginByType?.('Bloom')
    if (!plugin) return

    let changed = false
    if (opts.enabled !== undefined && plugin.enabled !== Boolean(opts.enabled)) {
        plugin.enabled = Boolean(opts.enabled)
        changed = true
    }
    const pass = plugin.pass?.passObject
    if (pass) {
        if (opts.intensity !== undefined && Math.abs((pass.intensity ?? 0) - Number(opts.intensity)) > 1e-4) {
            pass.intensity = Number(opts.intensity)
            changed = true
        }
        if (opts.threshold !== undefined && Math.abs((pass.threshold ?? 2) - Number(opts.threshold)) > 1e-4) {
            pass.threshold = Number(opts.threshold)
            changed = true
        }
        if (opts.softThreshold !== undefined && Math.abs((pass.softThreshold ?? 0.5) - Number(opts.softThreshold)) > 1e-4) {
            pass.softThreshold = Number(opts.softThreshold)
            changed = true
        }
        if (opts.radius !== undefined && Math.abs((pass.radius ?? 0.6) - Number(opts.radius)) > 1e-4) {
            pass.radius = Number(opts.radius)
            changed = true
        }
        if (opts.power !== undefined) {
            const pwr = Math.max(0.2, Math.min(10, Number(opts.power)))
            if (Math.abs((pass.power ?? 1) - pwr) > 1e-4) {
                pass.power = pwr
                changed = true
            }
        }
        if (opts.iterations !== undefined) {
            const profile = getDeviceQualityProfile(opts.qualityTier)
            const nextIter = Math.max(0, Math.min(profile.bloomIterations, Math.round(Number(opts.iterations))))
            if (pass.bloomIterations !== nextIter) {
                pass.bloomIterations = nextIter
                changed = true
            }
        }
    }
    if (changed) {
        plugin.setDirty?.()
        viewer.setDirty?.()
    }
}

export function updateSSAO(viewer, opts = {}) {
    const plugin = viewer?.getPluginByType?.('SSAO')
    if (!plugin) return

    const profile = getDeviceQualityProfile(opts.qualityTier)
    let changed = false
    if (opts.enabled !== undefined) {
        const want = Boolean(opts.enabled) && profile.ssaoAllowed
        if (plugin.enabled !== want) {
            plugin.enabled = want
            changed = true
        }
    }
    const params = plugin.passes?.ssao?.passObject?.parameters
    if (params) {
        if (opts.intensity !== undefined) {
            const v = Math.max(0, Math.min(5, Number(opts.intensity)))
            if (Math.abs((params.intensity ?? 0) - v) > 1e-4) { params.intensity = v; changed = true }
        }
        if (opts.radius !== undefined) {
            const v = Math.max(0.1, Math.min(20, Number(opts.radius)))
            if (Math.abs((params.occlusionWorldRadius ?? 1) - v) > 1e-4) { params.occlusionWorldRadius = v; changed = true }
        }
        if (opts.bias !== undefined && Math.abs((params.bias ?? 0) - Number(opts.bias)) > 1e-4) { params.bias = Number(opts.bias); changed = true }
        if (opts.falloff !== undefined && Math.abs((params.falloff ?? 0) - Number(opts.falloff)) > 1e-4) { params.falloff = Number(opts.falloff); changed = true }
        if (opts.useSmallScaleAO !== undefined && Boolean(params.useSmallScaleAO) !== Boolean(opts.useSmallScaleAO)) { params.useSmallScaleAO = Boolean(opts.useSmallScaleAO); changed = true }
        if (opts.intensitySmallAO !== undefined && Math.abs((params.intensitySmallAO ?? 0) - Number(opts.intensitySmallAO)) > 1e-4) { params.intensitySmallAO = Number(opts.intensitySmallAO); changed = true }
    }
    if (changed) plugin.setDirty?.()
}

export function updateSSR(viewer, opts = {}) {
    const plugin = viewer?.getPluginByType?.('SSReflection')
    if (!plugin) return

    const profile = getDeviceQualityProfile(opts.qualityTier)
    let changed = false
    if (opts.enabled !== undefined) {
        const want = Boolean(opts.enabled) && profile.ssrAllowed
        if (plugin.enabled !== want) {
            plugin.enabled = want
            changed = true
        }
    }
    const pass = plugin.passes?.ssr?.passObject
    if (pass) {
        if (opts.intensity !== undefined) {
            const v = Math.max(0, Math.min(4, Number(opts.intensity)))
            if (Math.abs((pass.intensity ?? 1) - v) > 1e-4) { pass.intensity = v; changed = true }
        }
        if (opts.power !== undefined) {
            const v = Math.max(0, Math.min(3, Number(opts.power)))
            if (Math.abs((pass.power ?? 1) - v) > 1e-4) { pass.power = v; changed = true }
        }
        if (opts.objectRadius !== undefined) {
            const v = Math.max(0.01, Math.min(2, Number(opts.objectRadius)))
            if (Math.abs((pass.objectRadius ?? 0.5) - v) > 1e-4) { pass.objectRadius = v; changed = true }
        }
        if (opts.autoRadius !== undefined && Boolean(pass.autoRadius) !== Boolean(opts.autoRadius)) { pass.autoRadius = Boolean(opts.autoRadius); changed = true }
        if (opts.tolerance !== undefined) {
            const v = Math.max(0.1, Math.min(5, Number(opts.tolerance)))
            if (Math.abs((pass.tolerance ?? 0.5) - v) > 1e-4) { pass.tolerance = v; changed = true }
        }
        if (opts.stepCount !== undefined) {
            const v = Math.max(1, Math.min(32, Math.round(Number(opts.stepCount))))
            if (pass.stepCount !== v) { pass.stepCount = v; changed = true }
        }
    }
    if (changed) plugin.setDirty?.()
}

export function updateSSBevel(viewer, opts = {}) {
    const plugin = viewer?.getPluginByType?.('SSBevelPlugin')
    const normalBuffer = viewer?.getPluginByType?.('NormalBufferPlugin')
    if (!plugin) return

    let changed = false
    const want = opts.enabled !== undefined ? Boolean(opts.enabled) : plugin.enabled
    if (want && normalBuffer && !normalBuffer.enabled) {
        normalBuffer.enabled = true
        changed = true
    }
    if (plugin.enabled !== want) {
        plugin.enabled = want
        changed = true
    }
    const pass = plugin.pass?.passObject
    if (pass) {
        if (Boolean(pass.sceneBevel) !== want) {
            pass.sceneBevel = want
            changed = true
        }
        if (opts.radius !== undefined) {
            const r = Math.max(0, Math.min(16, Number(opts.radius)))
            if (Math.abs((pass.sceneBevelRadius ?? 2) - r) > 1e-4) {
                pass.sceneBevelRadius = r
                changed = true
            }
        }
    }
    if (changed) plugin.setDirty?.()
}

export function updateSSContactShadows(viewer, opts = {}) {
    const plugin = viewer?.getPluginByType?.('SSContactShadows')
    if (!plugin) return

    let changed = false
    if (opts.enabled !== undefined && plugin.enabled !== Boolean(opts.enabled)) { plugin.enabled = Boolean(opts.enabled); changed = true }
    if (opts.intensity !== undefined && Math.abs((plugin.intensity ?? 1) - Number(opts.intensity)) > 1e-4) { plugin.intensity = Number(opts.intensity); changed = true }
    if (opts.radius !== undefined && Math.abs((plugin.radius ?? 0.015) - Number(opts.radius)) > 1e-4) { plugin.radius = Number(opts.radius); changed = true }
    if (opts.tolerance !== undefined && Math.abs((plugin.tolerance ?? 0.5) - Number(opts.tolerance)) > 1e-4) { plugin.tolerance = Number(opts.tolerance); changed = true }
    if (changed) plugin.setDirty?.()
}

export function updateDepthOfField(viewer, opts = {}) {
    const plugin = viewer?.getPluginByType?.('DepthOfField')
    if (!plugin) return
    if (opts.enabled === undefined || plugin.enabled === Boolean(opts.enabled)) return
    plugin.enabled = Boolean(opts.enabled)
    plugin.setDirty?.()
}

function getGroundBlendExtension(ground) {
    if (!ground) return null
    if (!ground.__aurumBlendExtension) {
        ground.__aurumBlendExtension = {
            extraUniforms: {
                uAurumBlendMode: { value: 0 }, // 0: infinity, 1: showcase spotlight pool, 2: full plane
                uAurumReflectorOn: { value: 0 },
                uAurumShadowOn: { value: 1 },
                uAurumGroundSize: { value: 26 },
                uAurumSoftContact: { value: 0 },
                uAurumFloorMatte: { value: 0 },
                uAurumStageTint: { value: new Color('#111827') },
            },
            extraDefines: {
                USE_UV: '',
            },
            parsFragmentSnippet: () => `
                uniform float uAurumBlendMode;
                uniform float uAurumReflectorOn;
                uniform float uAurumShadowOn;
                uniform float uAurumGroundSize;
                uniform float uAurumSoftContact;
                uniform float uAurumFloorMatte;
                uniform vec3 uAurumStageTint;
                #ifdef USE_ALPHAMAP
                float aurumFilteredAlphaDepth(sampler2D mapTex, vec2 uv) {
                    vec2 texel = vec2(1.0 / 1024.0) * 3.1;
                    float c  = unpackRGBAToDepth(texture2D(mapTex, uv));
                    float s1 = unpackRGBAToDepth(texture2D(mapTex, uv + vec2( texel.x,  0.0)));
                    float s2 = unpackRGBAToDepth(texture2D(mapTex, uv + vec2(-texel.x,  0.0)));
                    float s3 = unpackRGBAToDepth(texture2D(mapTex, uv + vec2( 0.0,  texel.y)));
                    float s4 = unpackRGBAToDepth(texture2D(mapTex, uv + vec2( 0.0, -texel.y)));
                    float s5 = unpackRGBAToDepth(texture2D(mapTex, uv + vec2( texel.x,  texel.y) * 1.45));
                    float s6 = unpackRGBAToDepth(texture2D(mapTex, uv + vec2(-texel.x,  texel.y) * 1.45));
                    float s7 = unpackRGBAToDepth(texture2D(mapTex, uv + vec2( texel.x, -texel.y) * 1.45));
                    float s8 = unpackRGBAToDepth(texture2D(mapTex, uv + vec2(-texel.x, -texel.y) * 1.45));
                    return (c * 2.0 + s1 + s2 + s3 + s4 + (s5 + s6 + s7 + s8) * 0.75) / 9.0;
                }
                #endif
            `,
            computeCacheKey: (_mat) => {
                const hasRef = Boolean(ground.groundReflection && ground.material?.reflectorMatExtension)
                return `aurumBlend_v8_ref${hasRef ? 1 : 0}`
            },
            shaderExtender: (shader) => {
                if (!shader.fragmentShader.includes('#include <tonemapping_fragment>')) return
                // Smooth 9-tap float filtering on ShadowMapBaker's unpacked RGBA depth so baked floor shadows have zero concentric rings or jagged edges
                shader.fragmentShader = shader.fragmentShader.replace(
                    /unpackRGBAToDepth\s*\(\s*texture2D\s*\(\s*alphaMap\s*,\s*vAlphaMapUv\s*\)\s*\)/g,
                    'aurumFilteredAlphaDepth(alphaMap, vAlphaMapUv)'
                )
                const hasRef = shader.fragmentShader.includes('tRefDiffuse') && shader.fragmentShader.includes('vRefUv')
                const refMaskBlock = hasRef ? `
                    if (uAurumReflectorOn > 0.5 && uAurumShadowOn < 0.5 && uAurumBlendMode < 0.5) {
                        vec2 rUv = vRefUv.xy / max(0.0001, vRefUv.w);
                        vec2 px = vec2(2.5) / max(vec2(1.0), tRefDiffuseSize);
                        float a0 = texture2D(tRefDiffuse, rUv).a;
                        float a1 = texture2D(tRefDiffuse, rUv + vec2(px.x, 0.0)).a;
                        float a2 = texture2D(tRefDiffuse, rUv - vec2(px.x, 0.0)).a;
                        float a3 = texture2D(tRefDiffuse, rUv + vec2(0.0, px.y)).a;
                        float a4 = texture2D(tRefDiffuse, rUv - vec2(0.0, px.y)).a;
                        float cov = (a0 * 2.0 + a1 + a2 + a3 + a4) / 6.0;
                        float refEdge = smoothstep(0.06, 0.45, cov);
                        gl_FragColor.a *= refEdge;
                    }
                ` : ''

                shader.fragmentShader = shader.fragmentShader.replace(
                    '#include <tonemapping_fragment>',
                    `#ifndef OPAQUE
                    #ifdef USE_UV
                    vec2 pWorld = (vUv - vec2(0.5)) * max(4.0, uAurumGroundSize);
                    float wDist = length(pWorld);
                    if (uAurumBlendMode < 0.5) {
                        // Mode 0: Infinity — fade cleanly inside ShadowMapBaker frustum so diagonal frustum edges never appear
                        float infFade = pow(clamp(1.0 - smoothstep(2.4, 9.6, wDist), 0.0, 1.0), 1.85);
                        gl_FragColor.a *= infFade;
                        ${refMaskBlock}
                    } else if (uAurumBlendMode < 1.5) {
                        // Mode 1: Spotlight — tight circular studio spotlight pad right underneath the jewelry
                        float poolFade = pow(clamp(1.0 - smoothstep(1.35, 3.55, wDist), 0.0, 1.0), 1.75);
                        gl_FragColor.a *= poolFade;
                    }
                    if (uAurumSoftContact > 0.5 && uAurumBlendMode < 1.5) {
                        float contactPool = pow(clamp(1.0 - smoothstep(0.0, 1.45, wDist), 0.0, 1.0), 3.1);
                        float contactAlpha = contactPool * 0.34;
                        float refKeep = clamp(gl_FragColor.a * 1.4, 0.0, 1.0);
                        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.015, 0.02, 0.035), contactPool * 0.78 * (1.0 - refKeep * 0.55));
                        gl_FragColor.a = max(gl_FragColor.a, contactAlpha);
                    }
                    if (uAurumShadowOn > 0.5 && uAurumReflectorOn < 0.5) {
                        // Feather away Monte Carlo sparse floor noise (<0.014) smoothly with zero jagged contour
                        float rawA = max(0.0, gl_FragColor.a - 0.014);
                        gl_FragColor.a = rawA * smoothstep(0.0, 0.05, rawA);
                    }
                    if (uAurumFloorMatte > 0.01) {
                        // Optional studio matte micro-grain texture on the showcase floor without murky flat oval slabs
                        float fg1 = fract(sin(dot(floor(pWorld * 145.0), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
                        float fg2 = fract(sin(dot(floor(pWorld * 58.0), vec2(93.9898, 67.345))) * 24634.6345) - 0.5;
                        float grain = (fg1 * 0.65 + fg2 * 0.35) * 0.08 * uAurumFloorMatte;
                        float matteReach = uAurumBlendMode > 1.5
                            ? 1.0
                            : (uAurumBlendMode > 0.5
                                ? pow(clamp(1.0 - smoothstep(1.35, 3.55, wDist), 0.0, 1.0), 1.4)
                                : pow(clamp(1.0 - smoothstep(1.6, 7.2, wDist), 0.0, 1.0), 1.55));
                        if (gl_FragColor.a > 0.004) {
                            gl_FragColor.rgb = clamp(gl_FragColor.rgb + vec3(grain), 0.0, 1.0);
                        } else {
                            gl_FragColor.rgb = clamp(uAurumStageTint + vec3(grain * 1.4), 0.0, 1.0);
                            gl_FragColor.a = max(gl_FragColor.a, matteReach * abs(grain) * 1.25);
                        }
                    }
                    // Fade floor cleanly only at near-horizontal / underside orbit angles so grazing reflections never clip
                    float aurumViewCos = dot(normalize(geometryNormal), normalize(geometryViewDir));
                    float aurumHorizonFade = smoothstep(0.008, 0.06, aurumViewCos);
                    gl_FragColor.a *= aurumHorizonFade;
                    if (gl_FragColor.a < 0.0005) discard;
                    #endif
                    #endif
                    #include <tonemapping_fragment>`
                )
            },
            isCompatible: (m) => Boolean(m?.isMeshStandardMaterial2 || m?.isMeshStandardMaterial),
        }
    }
    return ground.__aurumBlendExtension
}

function installSmoothShadowBaker(ground) {
    const sb = ground?.shadowBaker
    if (!sb || sb.__aurumSmoothPatched || typeof sb.updateShadow !== 'function') return
    sb.__aurumSmoothPatched = true
    const origUpdateShadow = sb.updateShadow.bind(sb)
    sb.updateShadow = function (...args) {
        if (ground.__aurumDraggingTransform) return false
        if (this._shadowBlurMat?.uniforms?.step) {
            // Keep separable blur gentle so pixel teeth soften without bloating huge scalloped lobes
            this._shadowBlurMat.uniforms.step.value = 0.78
        }
        const ran = origUpdateShadow(...args)
        if (ran) {
            // Smooth initial frames 1-3 cleanly at exact shadow target size so moving/resetting never stamps hard teeth
            if (this._frameNumber <= 3 && this._target && this._viewer?.renderer && typeof this._applySmoothFilter === 'function') {
                const temp = this._viewer.renderer.getTempTarget({
                    type: this._target.texture?.type,
                    depthBuffer: false,
                    size: { width: this._target.width, height: this._target.height },
                })
                if (temp) {
                    try {
                        this._applySmoothFilter(this._target, temp)
                    } catch {
                        // Ignore temp filter errors if WebGL target unavailable
                    } finally {
                        this._viewer.renderer.releaseTempTarget?.(temp)
                    }
                }
            }
            if (this.materialExtension?.extraUniforms?.transitionOpacity) {
                const t = this._frameNumber <= 5 ? (0.35 + 0.65 * (Math.max(0, this._frameNumber - 1) / 4)) : 1.0
                this.materialExtension.extraUniforms.transitionOpacity.value = t
            }
        }
        return ran
    }
}

export function updateGround(viewer, opts = {}) {
    const ground = viewer?.getPluginByType?.('Ground')
    if (!ground) return

    let shadowConfigChanged = false

    const wantReflection = Boolean(opts.groundReflection ?? ground.groundReflection)
    const wantPhysical = Boolean(opts.physicalReflections ?? ground.physicalReflections)
    const isMirrorFloor = Boolean(wantReflection && !wantPhysical)
    // Never combine baked ShadowMapBaker alphaMap cutouts onto a reflective mirror floor (prevents bright halo cutouts)
    const wantBakedShadow = !isMirrorFloor && Boolean(opts.bakedShadows !== undefined ? opts.bakedShadows : ground.bakedShadows)

    if (opts.enabled !== undefined) {
        ground.visible = Boolean(opts.enabled)
        ground.enabled = Boolean(opts.enabled)
    }
    ground.bakedShadows = wantBakedShadow
    if (opts.groundReflection !== undefined) ground.groundReflection = wantReflection
    if (opts.physicalReflections !== undefined) ground.physicalReflections = wantPhysical
    if (opts.tonemapGround !== undefined) ground.tonemapGround = Boolean(opts.tonemapGround)
    if (opts.limitCameraAboveGround !== undefined) ground.limitCameraAboveGround = Boolean(opts.limitCameraAboveGround)
    if (opts.autoFrustumSize !== undefined) ground.autoFrustumSize = Boolean(opts.autoFrustumSize)
    if (opts.autoBakeShadows !== undefined) ground.autoBakeShadows = Boolean(opts.autoBakeShadows)
    const blendMode = opts.groundBlendMode || 'infinity'
    const qualityProfile = getDeviceQualityProfile()
    // Keep studio ground catcher/mirror out of Depth/SSR post-passes even in Plane mode so shadows never write GBuffer grey slabs
    ground.renderToDepth = false
    ground.useModelBounds = true
    const resolvedSize = blendMode === 'plane'
        ? Math.max(Number(opts.size ?? 26), 72)
        : (opts.size !== undefined ? Math.max(2, Number(opts.size)) : undefined)
    if (resolvedSize !== undefined) {
        if (Math.abs((ground.size ?? 8) - resolvedSize) > 0.01) {
            ground.size = resolvedSize
            shadowConfigChanged = true
        }
    }
    // Engine computes groundY = minY - yOffset, so positive yOffset keeps floor strictly underneath the lowest prong/shank
    const rawYOffset = opts.yOffset !== undefined ? Math.max(0.015, Math.abs(Number(opts.yOffset)) || 0.018) : undefined
    if (rawYOffset !== undefined) {
        if (Math.abs((ground.yOffset ?? 0) - rawYOffset) > 0.001) {
            ground.yOffset = rawYOffset
            shadowConfigChanged = true
        }
    } else if ((ground.yOffset ?? 0) < 0.015) {
        ground.yOffset = 0.018
        shadowConfigChanged = true
    }

    // Ensure _shadowBaker and reflector extensions are initialized BEFORE applying material overrides
    ground.refreshTransform?.()
    ground.refreshOptions?.()

    const sb = ground.shadowBaker
    if (sb) {
        installSmoothShadowBaker(ground)
        if (sb.shadowMapType !== PCFSoftShadowMap) {
            sb.shadowMapType = PCFSoftShadowMap
            shadowConfigChanged = true
        }
        // Keep separable Gaussian blur ON for baked shadows so moving/frame-1 samples never look blocky
        if (!sb.smoothShadow) {
            sb.smoothShadow = true
            shadowConfigChanged = true
        }
        const modeChanged = opts.groundMapMode && sb.groundMapMode !== opts.groundMapMode
        if (modeChanged) {
            sb.groundMapMode = opts.groundMapMode
            shadowConfigChanged = true
        }
        if (wantBakedShadow && (modeChanged || (ground.material && !ground.material[sb.groundMapMode]))) {
            if (!sb._target) sb.updateShadow?.()
            sb.cleanupMaterial?.()
            sb._updateMaterial?.()
            shadowConfigChanged = true
        } else if (!wantBakedShadow && ground.material) {
            // Actively strip leftover shadow textures when mirror floor is active
            sb.cleanupMaterial?.()
            ground.material.alphaMap = null
            ground.material.aoMap = null
            ground.material.map = null
            if (ground.material.userData) {
                ground.material.userData.ALPHA_I_RGBA_PACKING = false
                ground.material.userData.MAP_I_RGBA_PACKING = false
            }
        }
        if (opts.alphaVignette !== undefined) sb.alphaVignette = Boolean(opts.alphaVignette)
        else sb.alphaVignette = true
        const targetMaxFrames = Math.max(20, Math.round(Number(opts.maxFrameNumber ?? qualityProfile.shadowMaxFrames ?? 96)))
        if (sb.maxFrameNumber !== targetMaxFrames) {
            sb.maxFrameNumber = targetMaxFrames
            shadowConfigChanged = true
        }

        const light = sb.light
        if (light) {
            const rp = light.randomParams
            if (rp) {
                if (opts.shadowSpread !== undefined && Math.abs((rp.spread ?? 0.9) - Number(opts.shadowSpread)) > 0.002) {
                    rp.spread = Math.max(0.01, Math.min(2.0, Number(opts.shadowSpread)))
                    shadowConfigChanged = true
                }
                if (opts.shadowFocus !== undefined && Math.abs((rp.focus ?? 1.0) - Number(opts.shadowFocus)) > 0.002) {
                    rp.focus = Math.max(0.05, Math.min(2.0, Number(opts.shadowFocus)))
                    shadowConfigChanged = true
                }
                if (opts.shadowDirection && Array.isArray(opts.shadowDirection) && rp.direction?.set) {
                    const [dx, dy, dz] = opts.shadowDirection
                    if (
                        Math.abs(rp.direction.x - dx) > 0.005 ||
                        Math.abs(rp.direction.y - dy) > 0.005 ||
                        Math.abs(rp.direction.z - dz) > 0.005
                    ) {
                        rp.direction.set(dx, dy, dz)
                        shadowConfigChanged = true
                    }
                } else if (opts.shadowAngle !== undefined && rp.direction?.set) {
                    const ang = Number(opts.shadowAngle)
                    const dx = Number((Math.cos(ang) * 1.15).toFixed(4))
                    const dz = Number((Math.sin(ang) * 1.15).toFixed(4))
                    const dy = 0.96
                    if (Math.abs(rp.direction.x - dx) > 0.005 || Math.abs(rp.direction.z - dz) > 0.005) {
                        rp.direction.set(dx, dy, dz)
                        shadowConfigChanged = true
                    }
                }
            }
            const sp = light.shadowParams
            if (sp) {
                const minFrustum = blendMode === 'plane' ? 28 : 22
                const desiredFrustum = Math.max(minFrustum, Math.min(34, Number(opts.shadowFrustumSize ?? minFrustum)))
                if (Math.abs((sp.frustumSize ?? 4) - desiredFrustum) > 0.05) {
                    sp.frustumSize = desiredFrustum
                    light.updateShadowParams?.()
                    shadowConfigChanged = true
                }
            }
        }
    }

    if (ground.material) {
        const isPureShadowCatcher = wantBakedShadow && sb?.groundMapMode === 'alphaMap'
        if (isPureShadowCatcher) {
            // Keep shadow catcher unlit matte dark ink so shadow boundaries never glow with HDRI/golden specular rims
            ground.material.color?.set?.(opts.color && !/^#(fff|fae|fbe|fff)/i.test(opts.color) ? opts.color : '#080c14')
            ground.material.roughness = 1.0
            ground.material.metalness = 0.0
        } else {
            if (opts.color && ground.material.color?.set) {
                ground.material.color.set(opts.color)
            }
            if (opts.roughness !== undefined) {
                ground.material.roughness = Number(opts.roughness)
            }
            if (opts.metalness !== undefined) {
                ground.material.metalness = Number(opts.metalness)
            }
        }
        if ('envMapIntensity' in ground.material) {
            ground.material.envMapIntensity = isPureShadowCatcher ? 0.0 : isMirrorFloor ? 0.06 : 1.0
        }
        if (opts.opacity !== undefined) {
            ground.material.opacity = Math.max(0.05, Math.min(1, Number(opts.opacity)))
        } else if (ground.material.opacity !== 1) {
            ground.material.opacity = 1
        }
        const wantTrans = opts.transparent !== undefined
            ? (Boolean(opts.transparent) || sb?.groundMapMode === 'alphaMap' || isMirrorFloor)
            : (Boolean(ground.material.transparent) || sb?.groundMapMode === 'alphaMap' || isMirrorFloor)
        let matShaderDirty = false
        if (ground.material.transparent !== wantTrans || ground.material.alphaTest !== 0 || ground.material.side !== FrontSide) {
            ground.material.transparent = wantTrans
            ground.material.alphaTest = 0
            ground.material.side = FrontSide
            ground.material.needsUpdate = true
            matShaderDirty = true
        }
        ground.material.depthWrite = false
        if (ground.material.materialObject?.userData) {
            ground.material.materialObject.userData.ssreflDisabled = true
            ground.material.materialObject.userData.renderToDepth = false
        }
        if (opts.shadowIntensity !== undefined && 'aoMapIntensity' in ground.material) {
            ground.material.aoMapIntensity = Math.max(0, Math.min(2, Number(opts.shadowIntensity)))
        }
        const blendExt = getGroundBlendExtension(ground)
        if (blendExt) {
            const exts = Array.isArray(ground.material.materialExtensions) ? ground.material.materialExtensions : []
            if (!exts.includes(blendExt) && typeof ground.material.registerMaterialExtensions === 'function') {
                ground.material.registerMaterialExtensions([blendExt])
                matShaderDirty = true
            }
            // CRITICAL: Always place blendExt LAST so Reflector2 & ShadowMapBaker inject tRefDiffuse/vRefUv first
            if (Array.isArray(ground.material.materialExtensions)) {
                const idx = ground.material.materialExtensions.indexOf(blendExt)
                if (idx !== -1 && idx !== ground.material.materialExtensions.length - 1) {
                    ground.material.materialExtensions = [
                        ...ground.material.materialExtensions.filter((e) => e !== blendExt),
                        blendExt,
                    ]
                    matShaderDirty = true
                }
            }
            blendExt.extraUniforms.uAurumBlendMode.value =
                blendMode === 'plane' ? 2 : blendMode === 'pool' ? 1 : 0
            blendExt.extraUniforms.uAurumReflectorOn.value = isMirrorFloor ? 1 : 0
            blendExt.extraUniforms.uAurumShadowOn.value = wantBakedShadow && sb ? 1 : 0
            blendExt.extraUniforms.uAurumGroundSize.value = Number(ground.size ?? resolvedSize ?? 26)
            blendExt.extraUniforms.uAurumSoftContact.value = opts.softContactShadow ? 1 : 0
            blendExt.extraUniforms.uAurumFloorMatte.value = Math.max(0, Math.min(2, Number(opts.floorMatte ?? 0)))
            if (opts.stageTint && blendExt.extraUniforms.uAurumStageTint?.value?.set) {
                blendExt.extraUniforms.uAurumStageTint.value.set(opts.stageTint)
            }
            const hasRefNow = Boolean(ground.groundReflection && ground.material.reflectorMatExtension)
            if (ground.__aurumLastHasRef !== hasRefNow) {
                ground.__aurumLastHasRef = hasRefNow
                matShaderDirty = true
            }
            if (matShaderDirty) {
                ground.material.needsUpdate = true
                blendExt.setDirty?.()
                ground.material.setDirty?.()
                sb?.materialExtension?.setDirty?.()
            }
        } else if (matShaderDirty) {
            ground.material.setDirty?.()
        }
    }
    const refMesh = ground.mesh?.modelObject || ground.mesh
    if (refMesh) {
        refMesh.receiveShadow = Boolean(wantBakedShadow)
    }
    if (refMesh && 'transparentReflectionBackground' in refMesh) {
        refMesh.transparentReflectionBackground = Boolean(opts.transparent ?? true)
        if (!refMesh.__aurumClearHooked && typeof refMesh.onBeforeRender === 'function') {
            refMesh.__aurumClearHooked = true
            const origOnBeforeRender = refMesh.onBeforeRender
            refMesh.onBeforeRender = function (renderer, scene, camera, geometry, material, group) {
                const wantTransparent = Boolean(this.transparentReflectionBackground)
                const prevClearCol = renderer.getClearColor(new Color())
                const prevClearAlpha = renderer.getClearAlpha()
                const origDispatch = scene?.dispatchEvent
                const origOnSceneUpdate = scene?._onSceneUpdate
                const origSceneSetDirty = scene?.setDirty
                const origViewerSetDirty = viewer?.setDirty
                if (wantTransparent) {
                    const rt = this.getRenderTarget?.()
                    if (rt && this.reflectionTargetNeedsUpdate) {
                        const prevTarget = renderer.getRenderTarget()
                        renderer.setRenderTarget(rt)
                        renderer.setClearColor(0x000000, 0)
                        renderer.clear(true, true, true)
                        renderer.setRenderTarget(prevTarget)
                    }
                    renderer.setClearColor(0x000000, 0)
                    // Silence RootScene.background = null / restore side-effects inside YU.onBeforeRender so frameCount & Progressive accumulate cleanly
                    if (scene) {
                        scene._onSceneUpdate = () => scene
                        scene.setDirty = () => scene
                        scene.dispatchEvent = function (ev) {
                            if (ev?.type === 'backgroundChanged' || ev?.type === 'sceneUpdate' || ev?.type === 'update') return
                            return origDispatch?.apply(this, arguments)
                        }
                    }
                    if (viewer && origViewerSetDirty) {
                        viewer.setDirty = () => {}
                    }
                }
                try {
                    origOnBeforeRender.call(this, renderer, scene, camera, geometry, material, group)
                } finally {
                    if (wantTransparent) {
                        if (scene) {
                            scene.dispatchEvent = origDispatch
                            scene._onSceneUpdate = origOnSceneUpdate
                            scene.setDirty = origSceneSetDirty
                        }
                        if (viewer && origViewerSetDirty) {
                            viewer.setDirty = origViewerSetDirty
                        }
                        renderer.setClearColor(prevClearCol, prevClearAlpha)
                    }
                }
            }
        }
        if (ground.groundReflection) {
            refMesh.reflectionTargetNeedsUpdate = true
        }
    }

    if ((opts.rebake || shadowConfigChanged) && ground.bakedShadows) {
        ground.bakeShadows?.()
    }
    viewer.setDirty?.()
}

let _cachedBgKey = ''
let _cachedBgTex = null

/**
 * Paint fine suede/paper grain onto a 2D studio canvas so gradients feel photographic rather than flat.
 */
function paintMicroGrain(ctx, w, h, strength = 10) {
    const img = ctx.getImageData(0, 0, w, h)
    const d = img.data
    let seed = 1337
    for (let i = 0; i < d.length; i += 4) {
        seed = (seed * 1664525 + 1013904223) | 0
        const n = (((seed >> 16) & 0xff) - 128) * (strength / 128)
        d[i] = Math.max(0, Math.min(255, d[i] + n))
        d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n))
        d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n))
    }
    ctx.putImageData(img, 0, 0)
}

/**
 * Apply solid color, luxury procedural 1024px studio CanvasTexture backdrop, or custom texture.
 */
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
        // Untinted white multiplier so engine renders custom image/video backdrop textures at full true luminance
        viewer.scene.setBackgroundColor?.('#ffffff')
        viewer.scene.setBackground?.(customTexture)
        viewer.setDirty?.()
        return
    }

    const isPureWhiteSolid = (!bgType || bgType === 'solid') && (bgColor || '#ffffff').toLowerCase() === '#ffffff' && (outerColor || bgColor || '#ffffff').toLowerCase() === '#ffffff'
    const applyBgGrain = !isPureWhiteSolid && Boolean(matteEnabled) && (matteScope === 'backdrop' || matteScope === 'both') && Number(matteStrength ?? 0.85) > 0.01
    const grainFactor = applyBgGrain ? Math.max(0, Math.min(2, Number(matteStrength ?? 0.85))) : 0

    if ((!bgType || bgType === 'solid') && !applyBgGrain) {
        if (viewer.scene.background) {
            viewer.scene.background = null
        }
        viewer.scene.setBackgroundColor?.(bgColor || '#ffffff')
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
                // Luxury editorial spotlight over fine suede (like deep teal/emerald/ruby showcase)
                const base = ctx.createRadialGradient(size * 0.72, size * 0.28, 30, size * 0.5, size * 0.5, size * 0.85)
                base.addColorStop(0, innerColor || '#1e6e7d')
                base.addColorStop(0.5, bgColor || '#0d3b46')
                base.addColorStop(1, outerColor || '#05161b')
                ctx.fillStyle = base
                ctx.fillRect(0, 0, size, size)

                // Diagonal directional beam from upper right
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
                // Smooth editorial sapphire / satin depth with organic caustic luminance (zero stripes)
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
                // Smooth editorial obsidian & diffused amber photography glow with soft translucent optical bokeh bloom (no harsh ovals)
                const base = ctx.createRadialGradient(size * 0.5, size * 0.44, 15, size * 0.5, size * 0.48, size * 0.80)
                base.addColorStop(0, '#5e4112')
                base.addColorStop(0.38, '#2b1c07')
                base.addColorStop(0.72, '#0e0903')
                base.addColorStop(1, outerColor || '#030201')
                ctx.fillStyle = base
                ctx.fillRect(0, 0, size, size)

                ctx.save()
                ctx.globalCompositeOperation = 'screen'
                // Subtle wide atmospheric gold bloom clouds + delicate distant optical glints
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
    // Engine multiplies scene.background by backgroundColor; keep multiplier white so procedural backdrops don't crush to black
    viewer.scene.setBackgroundColor?.('#ffffff')
    viewer.scene.setBackground?.(_cachedBgTex)
    viewer.setDirty?.()
}

/**
 * Focus camera onto a specific mesh (matching Playground's `Pick / Focus` action).
 */
export async function focusMeshById(viewer, uuid, durationMs = 550) {
    if (!viewer || !uuid) return false
    let target = null
    viewer.scene?.modelRoot?.traverse((o) => {
        if (o.isMesh && o.uuid === uuid) target = o
    })
    if (!target) return false
    await viewer.fitToView?.(target, 2.0, durationMs)
    enforceCameraNearFar(viewer)
    return true
}

/**
 * Set telephoto macro camera FOV (jewelry studio default ~25-28 deg vs generic 45 deg).
 */
export function updateCameraFov(viewer, fov = 28) {
    const activeCam = viewer?.scene?.activeCamera
    if (!activeCam) return
    const nextFov = Math.max(15, Math.min(75, Number(fov) || 28))
    const currFov = activeCam.getCameraOptions?.()?.fov ?? activeCam.cameraObject?.fov
    if (currFov !== undefined && Math.abs(currFov - nextFov) < 0.05) {
        enforceCameraNearFar(viewer)
        return
    }

    if (activeCam.setCameraOptions) {
        activeCam.setCameraOptions({ fov: nextFov }, true)
    } else if (activeCam.cameraObject) {
        activeCam.cameraObject.fov = nextFov
        activeCam.cameraObject.updateProjectionMatrix?.()
        activeCam.setDirty?.()
    }
    enforceCameraNearFar(viewer)
    viewer.setDirty?.()
}

/**
 * Smoothly transition camera using `CameraViewPlugin` & `CameraView`.
 */
export async function animateToCameraPreset(viewer, camViewPreset, durationMs = 700) {
    if (!viewer || !camViewPreset) return
    const camPlugin = viewer.getPluginByType?.('CameraViews')
    const activeCam = viewer.scene?.activeCamera
    if (!camPlugin || !activeCam) return

    enforceCameraNearFar(viewer)

    // Compute scene bounding sphere around modelRoot so camera fits every ring scale cleanly
    const bounds = viewer.scene.getModelBounds?.(false, true)
    const center = bounds ? bounds.getCenter(new Vector3()) : new Vector3(0, 0, 0)
    const size = bounds ? bounds.getSize(new Vector3()) : new Vector3(2, 2, 2)
    const maxDim = Math.max(size.x, size.y, size.z, 0.5)

    // Normalize direction offset from preset's position/pos vector
    const rawDir = camViewPreset.position || camViewPreset.pos || [0, 1.5, 4.5]
    const dir = new Vector3(rawDir[0], rawDir[1], rawDir[2])
    const distScale = camViewPreset.distanceMultiplier ?? 1.85
    if (dir.lengthSq() < 1e-6) dir.set(0, 0.5, 1)
    dir.normalize()

    // Fit distance based on camera FOV & bounding radius
    const fovRad = ((activeCam.cameraObject?.fov ?? 45) * Math.PI) / 180
    const fitDist = (maxDim * 0.5 / Math.tan(fovRad * 0.5)) * distScale
    const targetPos = center.clone().addScaledVector(dir, fitDist)

    const view = new CameraView(
        targetPos,
        center.clone(),
        new Vector3(0, 1, 0),
        activeCam.cameraObject?.quaternion?.clone(),
        1
    )
    await camPlugin.animateToView(view, durationMs, 'easeInOutSine')
    enforceCameraNearFar(viewer)
}

export async function resetCameraView(viewer, durationMs = 650, heroPosition = [0.35, 0.88, -0.92]) {
    if (!viewer) return
    const camPlugin = viewer.getPluginByType?.('CameraViews')
    if (camPlugin?.camViews?.length > 0) {
        await camPlugin.resetToFirstView(durationMs)
        enforceCameraNearFar(viewer)
        return
    }
    // Use Playground elevated +Y hero angle so GLBs with underside/arbitrary baked cameras frame upright cleanly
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

/**
 * Export converged high-res snapshot via `CanvasSnipperPlugin`, optionally stamping Aurum Studio 3D watermark.
 */
export async function exportSnapshot(viewer, {
    filename = `aurum-studio-3d-${Date.now()}.png`,
    progressiveFrames = 32,
    mimeType = 'image/png',
    watermark = null,
} = {}) {
    if (!viewer) return false
    const snipper = viewer.getPluginByType?.('CanvasSnipper')
    const transfer = viewer.getPluginByType?.('FileTransferPlugin')

    const wantWatermark = Boolean(watermark?.enabled && watermark?.src)
    if (!wantWatermark && snipper && transfer) {
        await snipper.downloadSnapshot(filename, {
            waitForProgressive: true,
            progressiveFrames,
            mimeType,
        })
        return true
    }

    let rawDataUrl = ''
    if (snipper?.getDataUrl) {
        try {
            rawDataUrl = await snipper.getDataUrl({
                waitForProgressive: true,
                progressiveFrames,
                mimeType,
            })
        } catch {
            rawDataUrl = ''
        }
    }
    if (!rawDataUrl) {
        const canvas = viewer.canvas
        if (!canvas) return false
        rawDataUrl = canvas.toDataURL(mimeType)
    }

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

/**
 * Apply multi-hue rainbow diamond tinting via `RainbowDiamondPlugin`.
 */
export function applyRainbowDiamonds(viewer, {
    prefix = '',
    count = 24,
    loops = 1,
    colorHex = '#ff3b7f',
} = {}) {
    const rainbow = viewer?.getPluginByType?.('RainbowDiamondPlugin')
    if (!rainbow) return false
    rainbow.prefix = prefix
    rainbow.count = Math.max(1, Number(count))
    rainbow.loops = Number(loops)
    rainbow.color = new Color(colorHex)
    rainbow.colorItems()
    return true
}

/**
 * Extract model-embedded configurators (`MaterialConfiguratorPlugin`, `SwitchNodePlugin`, `CameraViews`).
 */
export function extractModelConfigurators(viewer) {
    if (!viewer) return { materialVariations: [], switchVariations: [], cameraViews: [] }

    const matConf = viewer.getPluginByType?.('MaterialConfiguratorPlugin')
    const switchPlug = viewer.getPluginByType?.('SwitchNodePlugin')
    const camPlug = viewer.getPluginByType?.('CameraViews')

    const materialVariations = (matConf?.variations || []).map((v, idx) => ({
        index: idx,
        uuid: v.uuid,
        title: v.title || v.uuid || `Variant ${idx + 1}`,
        selectedIndex: v.selectedIndex ?? 0,
        items: (v.materials || []).map((m, mi) => ({
            uuid: m.uuid,
            name: m.name || `Option ${mi + 1}`,
            colorHex: m.color?.getHexString ? `#${m.color.getHexString()}` : '#e5e7eb',
        })),
    }))

    const switchVariations = (switchPlug?.variations || []).map((v, idx) => {
        const parentObj = viewer.scene?.getObjectByName?.(v.name)
        return {
            index: idx,
            name: v.name,
            title: v.title || v.name || `Part ${idx + 1}`,
            selected: v.selected,
            items: (parentObj?.children || []).map((c, ci) => ({
                id: c.name || c.uuid,
                label: c.name || `Style ${ci + 1}`,
            })),
        }
    })

    const cameraViews = (camPlug?.camViews || []).map((cv, idx) => ({
        index: idx,
        name: cv.name || `View ${idx + 1}`,
        view: cv,
    }))

    return { materialVariations, switchVariations, cameraViews }
}

/**
 * Detect configurable material layers on the loaded scene and optionally scaffold a default `MaterialConfiguratorPlugin`.
 */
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
    const matConf = await viewer.getOrAddPlugin(MaterialConfiguratorPlugin)
    if (!matConf) return null

    const uniqueMats = new Map()
    viewer.scene.modelRoot.traverse((obj) => {
        if (!obj.isMesh || obj.userData?.isGroundMesh || obj.name === 'Ground Plane') return
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material
        if (!mat || uniqueMats.has(mat.uuid)) return
        uniqueMats.set(mat.uuid, { mat, isGem: Boolean(mat.isDiamondMaterial) })
    })

    if (uniqueMats.size === 0) return extractModelConfigurators(viewer)

    const metalSpecs = [
        { name: '18K Yellow Gold', hex: '#e2b659', roughness: 0.04 },
        { name: '18K White Gold', hex: '#d4d5d8', roughness: 0.03 },
        { name: '18K Rose Gold', hex: '#dfa088', roughness: 0.04 },
        { name: 'Platinum 950', hex: '#e6e7eb', roughness: 0.02 },
    ]
    const gemSpecs = [
        { name: 'Diamond', hex: '#fcfcfc', ior: 2.417, absorption: 1.0, boost: [0.892, 0.892, 0.986] },
        { name: 'Ruby', hex: '#e14276', ior: 1.77, absorption: 1.6, boost: [1.3, 0.16, 0.9] },
        { name: 'Sapphire', hex: '#1e45d4', ior: 1.77, absorption: 1.8, boost: [0.12, 0.42, 1.45] },
        { name: 'Emerald', hex: '#09e09d', ior: 1.58, absorption: 1.6, boost: [-0.3, 1.0, 1.0] },
    ]

    for (const { mat, isGem } of uniqueMats.values()) {
        if (matConf.findVariation(mat.uuid)) continue
        const variation = matConf.createVariation(mat, mat.name || (isGem ? 'Gemstones' : 'Metal'))
        variation.title = mat.name || (isGem ? 'Gemstones' : 'Precious Metal')
        variation.preview = 'color'
        variation.materials = []

        const specs = isGem ? gemSpecs : metalSpecs
        for (const sp of specs) {
            const clone = mat.clone()
            clone.name = sp.name
            clone.color?.set?.(sp.hex)
            if (isGem && clone.isDiamondMaterial) {
                clone.refractiveIndex = sp.ior
                clone.absorptionFactor = sp.absorption
                clone.boostFactors?.set?.(sp.boost[0], sp.boost[1], sp.boost[2])
            } else if (!isGem) {
                if ('metalness' in clone) clone.metalness = 1.0
                if ('roughness' in clone) clone.roughness = sp.roughness
            }
            clone.setDirty?.()
            variation.materials.push(clone)
        }
        variation.selectedIndex = 0
        matConf.variations.push(variation)
    }

    matConf.refreshUi?.()
    viewer.setDirty?.()
    return extractModelConfigurators(viewer)
}

/**
 * Build interactive scene tree hierarchy & node transform metadata for the Picking/Hierarchy inspector.
 */
export function buildSceneHierarchy(viewer) {
    const root = viewer?.scene?.modelRoot
    if (!root) return []

    const walk = (node, depth = 0) => {
        if (!node || node.userData?.isGroundMesh || node.name === 'Ground Plane') return null
        const mat = node.isMesh ? (Array.isArray(node.material) ? node.material[0] : node.material) : null
        const children = (node.children || [])
            .map((c) => walk(c, depth + 1))
            .filter(Boolean)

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
    viewer.scene?.setDirty?.({ sceneUpdate: true, geometryChanged: true })
    viewer.renderer?.reset?.()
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
    viewer.scene?.setDirty?.()
    viewer.setDirty?.()
    return true
}

export function applyPivotAction(viewer, uuid, action = 'center') {
    const obj = findObjectByUuid(viewer, uuid)
    if (!obj) return false
    if (action === 'center' && pivotToBBoxCenter) {
        pivotToBBoxCenter(obj)
    } else if (action === 'bottom' && pivotToPoint) {
        const box = new Box3().setFromObject(obj)
        const c = box.getCenter(new Vector3())
        c.y = box.min.y
        pivotToPoint(obj, c)
    } else if (action === 'origin' && pivotToPoint) {
        pivotToPoint(obj, new Vector3(0, 0, 0))
    }
    viewer.setDirty?.()
    return true
}

/**
 * Create an interactive `TransformControls2` gizmo bound to `viewer.scene.activeCamera.cameraObject` and `viewer.canvas`.
 */
export function setupTransformControls(viewer, onTransformChange) {
    const camObj = viewer?.scene?.activeCamera?.cameraObject
    const canvas = viewer?.canvas
    if (!viewer || !camObj || !canvas || !TransformControls2) return null

    const tc = new TransformControls2(camObj, canvas)
    tc.visible = false
    tc.enabled = false
    tc.setMode('translate')
    tc.setSpace('world')
    tc.setSize(0.75)

    const onDragChange = (e) => {
        viewer.__aurumGizmoDragging = Boolean(e.value)
        if (!e.value) viewer.__aurumGizmoDragEndTime = performance.now()
        const controls = viewer.scene?.activeCamera?.getControls?.()
        if (controls) controls.enabled = !e.value
        const g = viewer.getPluginByType?.('Ground')
        if (g) {
            g.__aurumDraggingTransform = Boolean(e.value)
            if (g.shadowBaker) {
                g.shadowBaker.shadowAutoUpdate = !e.value
                if (g.shadowBaker.materialExtension?.extraUniforms?.transitionOpacity) {
                    g.shadowBaker.materialExtension.extraUniforms.transitionOpacity.value = e.value ? 0.12 : 1.0
                }
                if (!e.value && g.bakedShadows) {
                    g.bakeShadows?.()
                }
            }
        }
        if (tc.object) tc.object.updateMatrixWorld?.(true)
        viewer.scene?.setDirty?.({ sceneUpdate: true, geometryChanged: true })
        const refMesh = g?.mesh?.modelObject || g?.mesh
        if (refMesh) refMesh.reflectionTargetNeedsUpdate = true
        viewer.renderer?.reset?.()
        viewer.setDirty?.()
    }
    const onObjChange = () => {
        if (tc.object) {
            tc.object.updateMatrixWorld?.(true)
            onTransformChange?.(tc.object)
        }
        viewer.scene?.setDirty?.({ sceneUpdate: true, geometryChanged: true })
        const g = viewer.getPluginByType?.('Ground')
        const refMesh = g?.mesh?.modelObject || g?.mesh
        if (refMesh) refMesh.reflectionTargetNeedsUpdate = true
        viewer.renderer?.reset?.()
        viewer.setDirty?.()
    }
    tc.addEventListener('dragging-changed', onDragChange)
    tc.addEventListener('objectChange', onObjChange)

    // Keep internal controls inside scene without altering model bounds when possible
    viewer.scene?.add?.(tc)

    return {
        controls: tc,
        attach(obj, enabled = true) {
            if (!obj) {
                tc.detach()
                tc.visible = false
                tc.enabled = false
            } else {
                tc.attach(obj)
                tc.visible = Boolean(enabled)
                tc.enabled = Boolean(enabled)
            }
            viewer.setDirty?.()
        },
        setEnabled(enabled) {
            const on = Boolean(enabled) && Boolean(tc.object)
            tc.visible = on
            tc.enabled = on
            viewer.setDirty?.()
        },
        setMode(mode) {
            if (['translate', 'rotate', 'scale'].includes(mode)) {
                tc.setMode(mode)
                viewer.setDirty?.()
            }
        },
        setSpace(space) {
            if (['world', 'local'].includes(space)) {
                tc.setSpace(space)
                viewer.setDirty?.()
            }
        },
        dispose() {
            tc.removeEventListener('dragging-changed', onDragChange)
            tc.removeEventListener('objectChange', onObjChange)
            tc.detach()
            viewer.scene?.remove?.(tc)
            tc.traverse?.((obj) => {
                if (!obj?.material) return
                if (Array.isArray(obj.material)) {
                    obj.material.forEach((m) => m?.dispose?.())
                    obj.material = undefined
                } else if (typeof obj.material.dispose !== 'function') {
                    obj.material = undefined
                }
            })
            try {
                tc.dispose?.()
            } catch {
                // Guard TransformControls gizmo material array disposal
            }
        },
    }
}

/**
 * Export 3D Scene GLB via `AssetExporterPlugin` + `GLTFDracoExportPlugin`.
 */
export async function exportSceneGlb(viewer, { compress = true, name = `aurum-scene-${Date.now()}` } = {}) {
    if (!viewer) return false
    try {
        if (compress && GLTFDracoExportPlugin) {
            await viewer.getOrAddPlugin(GLTFDracoExportPlugin)
        }
        const exporter = await viewer.getOrAddPlugin(AssetExporterPlugin)
        if (!exporter) return false
        exporter.exportOptions.compress = Boolean(compress)
        exporter.exportOptions.name = name
        await exporter.downloadSceneGlb()
        return true
    } catch (err) {
        console.error('[AurumStudio] GLB export failed:', err)
        return false
    }
}

/**
 * Record 360° turntable video via `CanvasRecorderPlugin`.
 */
export async function record360Turntable(viewer, { durationMs = 4000, ccw = false, angleRad = Math.PI * 2 } = {}) {
    if (!viewer || !CanvasRecorderPlugin) return false
    try {
        const rec = await viewer.getOrAddPlugin(CanvasRecorderPlugin)
        if (!rec) return false
        await rec.download360Recording(durationMs, ccw, angleRad)
        return true
    } catch (err) {
        console.error('[AurumStudio] 360 recording failed:', err)
        return false
    }
}

/**
 * Project engraved/surface SVG text onto a mesh using `SimpleTextPlugin`.
 */
export async function engraveTextOnMesh(viewer, mesh, textOpts = {}) {
    if (!viewer || !mesh || !SimpleTextPlugin) return false
    try {
        const plugin = await viewer.getOrAddPlugin(SimpleTextPlugin)
        if (!plugin) return false
        plugin.applyToBumpMap = textOpts.applyToBumpMap ?? true
        plugin.applyToMap = textOpts.applyToMap ?? true
        plugin.applyToAlphaMap = false
        await plugin.addText(mesh, {
            text: textOpts.text || 'Aurum Studio',
            fontFamily: textOpts.fontFamily || 'serif',
            fontSize: Number(textOpts.fontSize) || 56,
            textColor: textOpts.textColor || '#5c4d32',
            transparentBg: true,
            width: Number(textOpts.width) || 1024,
            height: Number(textOpts.height) || 512,
            xOffset: Number(textOpts.xOffset) || 0,
            yOffset: Number(textOpts.yOffset) || 0,
            textAnchor: textOpts.textAnchor || 'middle',
        })
        viewer.setDirty?.()
        return true
    } catch (err) {
        console.error('[AurumStudio] Engraving failed:', err)
        return false
    }
}

/**
 * CameraView CRUD + GLTFAnimation + Registered Plugin Inspection helpers.
 */
export async function addCurrentCameraView(viewer, name = '') {
    const camPlug = viewer?.getPluginByType?.('CameraViews')
    if (!camPlug) return []
    const view = camPlug.getCurrentCameraView?.()
    if (view) {
        view.name = name || `View ${camPlug.camViews.length + 1}`
        camPlug.addView(view)
    }
    return extractModelConfigurators(viewer).cameraViews
}

export function deleteCameraView(viewer, viewObj) {
    const camPlug = viewer?.getPluginByType?.('CameraViews')
    if (!camPlug || !viewObj) return []
    camPlug.deleteView(viewObj)
    return extractModelConfigurators(viewer).cameraViews
}

export function getGltfAnimations(viewer) {
    const animPlug = viewer?.getPluginByType?.('GLTFAnimation') || viewer?.getPlugin?.(GLTFAnimationPlugin)
    if (!animPlug) return { available: false, state: 'none', duration: 0, time: 0, clips: [] }
    const clips = []
    for (const group of animPlug.animations || []) {
        for (const c of group.clips || []) {
            clips.push({ name: c.name || `Clip ${clips.length + 1}`, duration: c.duration || 0 })
        }
    }
    return {
        available: true,
        state: animPlug.animationState || 'none',
        duration: animPlug.animationDuration || 0,
        time: animPlug.animationTime || 0,
        timeScale: animPlug.timeScale ?? 1,
        loop: animPlug.loopAnimations !== false,
        animateOnScroll: Boolean(animPlug.animateOnScroll),
        animateOnDrag: Boolean(animPlug.animateOnDrag),
        clips,
    }
}

export function controlGltfAnimation(viewer, action, payload) {
    const animPlug = viewer?.getPluginByType?.('GLTFAnimation') || viewer?.getPlugin?.(GLTFAnimationPlugin)
    if (!animPlug) return null
    if (action === 'play') animPlug.playAnimation?.()
    else if (action === 'playClip' && payload) animPlug.playClip?.(payload)
    else if (action === 'pause') animPlug.pauseAnimation?.()
    else if (action === 'resume') animPlug.resumeAnimation?.()
    else if (action === 'stop') animPlug.stopAnimation?.(true)
    else if (action === 'reset') animPlug.resetAnimation?.()
    else if (action === 'setTime') animPlug.setTime?.(Number(payload) || 0)
    else if (action === 'timeScale') animPlug.timeScale = Number(payload) || 1
    else if (action === 'loop') animPlug.loopAnimations = Boolean(payload)
    else if (action === 'scroll') animPlug.animateOnScroll = Boolean(payload)
    else if (action === 'drag') animPlug.animateOnDrag = Boolean(payload)
    viewer.setDirty?.()
    return getGltfAnimations(viewer)
}

export function listActivePlugins(viewer) {
    if (!viewer?.plugins) return []
    return Object.entries(viewer.plugins).map(([key, plugin]) => ({
        key,
        type: plugin?.constructor?.PluginType || key,
        enabled: plugin?.enabled !== undefined ? Boolean(plugin.enabled) : true,
        toggleable: plugin && 'enabled' in plugin,
    }))
}

export function togglePluginEnabled(viewer, key, enabled) {
    const plugin = viewer?.plugins?.[key] || viewer?.getPluginByType?.(key)
    if (!plugin || !('enabled' in plugin)) return listActivePlugins(viewer)
    plugin.enabled = Boolean(enabled)
    plugin.setDirty?.()
    viewer.setDirty?.()
    return listActivePlugins(viewer)
}

/**
 * Generate a realistic procedural studio hand Texture (CanvasTexture) for immediate client-side Ring Try-On.
 */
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

        // Subtle studio radial vignette
        const rad = ctx.createRadialGradient(450, 480, 120, 450, 550, 620)
        rad.addColorStop(0, 'rgba(255,255,255,0.55)')
        rad.addColorStop(1, 'rgba(180,170,160,0.28)')
        ctx.fillStyle = rad
        ctx.fillRect(0, 0, 900, 1100)

        // Stylized photoreal hand dorsal view (palm + 5 tapered fingers centered on Ring finger)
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
        // Wrist & palm
        ctx.moveTo(315, 1100)
        ctx.lineTo(315, 760)
        ctx.quadraticCurveTo(275, 650, 225, 575)
        // Pinky finger
        ctx.quadraticCurveTo(185, 420, 200, 320)
        ctx.arc(225, 320, 25, Math.PI, 0, false)
        ctx.quadraticCurveTo(260, 410, 290, 505)
        // Ring finger (center Hero finger around x=355, y=420)
        ctx.quadraticCurveTo(300, 310, 315, 205)
        ctx.arc(348, 205, 33, Math.PI, 0, false)
        ctx.quadraticCurveTo(380, 315, 392, 475)
        // Middle finger
        ctx.quadraticCurveTo(405, 270, 422, 155)
        ctx.arc(458, 155, 36, Math.PI, 0, false)
        ctx.quadraticCurveTo(494, 285, 504, 480)
        // Index finger
        ctx.quadraticCurveTo(525, 300, 548, 220)
        ctx.arc(580, 220, 32, Math.PI, 0, false)
        ctx.quadraticCurveTo(605, 360, 595, 560)
        // Thumb & outer palm
        ctx.quadraticCurveTo(665, 515, 730, 455)
        ctx.arc(755, 475, 28, -Math.PI * 0.65, Math.PI * 0.45, false)
        ctx.quadraticCurveTo(690, 620, 600, 770)
        ctx.lineTo(595, 1100)
        ctx.closePath()
        ctx.fill()
        ctx.restore()

        // Soft knuckle highlights & shadow creases
        ctx.fillStyle = 'rgba(255,244,236,0.24)'
        for (const [fx, fy, fw, fh] of [[225,360,18,75],[348,295,24,110],[458,255,26,120],[578,300,22,95]]) {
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
