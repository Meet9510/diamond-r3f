/**
 * ShaderPipeline.js — Aurum Studio 3D Material & Optical Controller
 *
 * Strictly grounded in `@aurum/render-core` optical pipeline:
 * - `DiamondMaterial` (`typeSlug === 'dmat'`, `isDiamondMaterial === true`)
 * - `GemRefractionPlugin` (`addGemInclusions`, `userData._gemInclusions`)
 * - `MeshStandardMaterial2` PBR + `AnisotropyPlugin`, `ThinFilmLayerPlugin`, `ClearcoatTintPlugin`
 */
import { Color } from '@aurum/render-core'

const clamp = (val, min, max) => Math.min(max, Math.max(min, val))

/**
 * Default RGB boost vector observed in `DiamondMaterial` (`XC`) constructor.
 */
export const DEFAULT_DIAMOND_BOOST = [0.892, 0.892, 0.98595025]

export class ShaderPipeline {
    constructor() {
        this.initialized = true
    }

    /**
     * Apply real `DiamondMaterial` optical parameters (from `DiamondMaterial.d.ts` & `XC` decorators).
     */
    applyDiamondOptics(material, advanced = {}, colorHex = null, sceneEnvIntensity = 1.0) {
        if (!material || !material.isDiamondMaterial) return false
        let dirty = false

        const setNum = (key, val) => {
            if (material[key] !== val) {
                material[key] = val
                dirty = true
            }
        }

        // Color & tinting
        if (colorHex) {
            const nextColor = new Color(colorHex)
            if (!material.color.equals(nextColor)) {
                material.color.copy(nextColor)
                dirty = true
            }
        }

        // Core optical parameters & bounds matching DiamondMaterial XC decorators
        if (advanced.ior !== undefined) setNum('refractiveIndex', clamp(Number(advanced.ior), 0, 4))
        if (advanced.dispersion !== undefined) setNum('dispersion', clamp(Number(advanced.dispersion), 0, 0.1))
        if (advanced.bounces !== undefined) setNum('rayBounces', clamp(Math.round(Number(advanced.bounces)), 1, 16))
        if (advanced.absorption !== undefined) setNum('absorptionFactor', clamp(Number(advanced.absorption), 0, 30))
        if (advanced.reflectivity !== undefined) setNum('reflectivity', clamp(Number(advanced.reflectivity), 0, 2))
        if (advanced.transmission !== undefined) setNum('transmission', clamp(Number(advanced.transmission), 0, 1))
        if (advanced.gammaFactor !== undefined) setNum('gammaFactor', clamp(Number(advanced.gammaFactor), 0.1, 4))
        if (advanced.squashFactor !== undefined) setNum('squashFactor', clamp(Number(advanced.squashFactor), 0.5, 1.5))
        if (advanced.geometryFactor !== undefined) setNum('geometryFactor', clamp(Number(advanced.geometryFactor), 0.05, 1.5))

        // RGB Boost Vector3 — supports per-gem Playground presets including negative channel shifts (e.g. Emerald [-0.3, 1, 1])
        if (material.boostFactors?.set) {
            const mult = advanced.sparkleBoost !== undefined ? Number(advanced.sparkleBoost) : 1.0
            const hasCustomBoost = advanced.boostR !== undefined || advanced.boostG !== undefined || advanced.boostB !== undefined
            const r = (advanced.boostR ?? DEFAULT_DIAMOND_BOOST[0]) * (hasCustomBoost ? 1 : mult)
            const g = (advanced.boostG ?? DEFAULT_DIAMOND_BOOST[1]) * (hasCustomBoost ? 1 : mult)
            const b = (advanced.boostB ?? DEFAULT_DIAMOND_BOOST[2]) * (hasCustomBoost ? 1 : mult)
            if (
                Math.abs(material.boostFactors.x - r) > 1e-6 ||
                Math.abs(material.boostFactors.y - g) > 1e-6 ||
                Math.abs(material.boostFactors.z - b) > 1e-6
            ) {
                material.boostFactors.set(r, g, b)
                dirty = true
            }
        }

        // Env map orientation & rotation offsets
        if (advanced.diamondOrientedEnvMap !== undefined) {
            setNum('diamondOrientedEnvMap', advanced.diamondOrientedEnvMap ? 1 : 0)
        }
        if (advanced.envMapRotationOffset !== undefined) {
            setNum('envMapRotationOffset', clamp(Number(advanced.envMapRotationOffset), -Math.PI, Math.PI))
        }
        if (advanced.envMapRotationOffsetX !== undefined) {
            setNum('envMapRotationOffsetX', clamp(Number(advanced.envMapRotationOffsetX), -Math.PI, Math.PI))
        }
        if (advanced.envMapRotationOffsetY !== undefined) {
            setNum('envMapRotationOffsetY', clamp(Number(advanced.envMapRotationOffsetY), -Math.PI, Math.PI))
        }
        if (advanced.envMapRotationOffsetZ !== undefined) {
            setNum('envMapRotationOffsetZ', clamp(Number(advanced.envMapRotationOffsetZ), -Math.PI, Math.PI))
        }
        if (advanced.envMapIndex !== undefined) {
            const idx = clamp(Math.round(Number(advanced.envMapIndex)), 0, 2)
            if (material.envMapIndex !== idx) {
                material.envMapIndex = idx
                dirty = true
            }
        }

        // Handle separateEnvMapIntensity flag (DiamondMaterial defaults it to `true` in constructor)
        const separate = advanced.separateEnvMapIntensity !== undefined ? Boolean(advanced.separateEnvMapIntensity) : true
        if (material.userData.separateEnvMapIntensity !== separate) {
            material.userData.separateEnvMapIntensity = separate
            dirty = true
        }
        if (separate) {
            if (advanced.envMapIntensity !== undefined) {
                setNum('envMapIntensity', clamp(Number(advanced.envMapIntensity), 0, 5))
            }
        } else {
            setNum('envMapIntensity', clamp(Number(sceneEnvIntensity ?? 1.0), 0, 5))
        }

        if (dirty) {
            material.setDirty?.()
        }
        return true
    }

    /**
     * Configure `GemRefractionPlugin` internal inclusions (`userData._gemInclusions`).
     */
    applyGemInclusions(viewer, material, inclusionParams = {}) {
        if (!viewer || !material?.isDiamondMaterial) return false
        const gemRefraction = viewer.getPluginByType?.('GemRefractionPlugin')
        if (!gemRefraction) return false

        const enabled = Boolean(inclusionParams.enabled)
        const wasEnabled = Boolean(material.userData._gemInclusions?.hasInclusions)

        if (!enabled && !wasEnabled) {
            return true
        }

        if (enabled) {
            if (!wasEnabled) {
                gemRefraction.addGemInclusions(material)
            }
            const inc = material.userData._gemInclusions
            if (inc) {
                inc.hasInclusions = true
                if (inclusionParams.blurRadius !== undefined) inc.blurRadius = clamp(Number(inclusionParams.blurRadius), 0, 1)
                if (inclusionParams.surfaceRoughness !== undefined) inc.surfaceRoughness = clamp(Number(inclusionParams.surfaceRoughness), 0, 1)
                if (inclusionParams.inclusionScale !== undefined) inc.inclusionScale = clamp(Number(inclusionParams.inclusionScale), 0.1, 10)
                if (inclusionParams.bumpScale !== undefined) inc.bumpScale = clamp(Number(inclusionParams.bumpScale), 0, 1)
                if (inclusionParams.surfaceScale !== undefined) inc.surfaceScale = clamp(Number(inclusionParams.surfaceScale), 0.1, 10)
                if (inclusionParams.normalScale !== undefined) inc.normalScale = clamp(Number(inclusionParams.normalScale), 0, 2)
                if (inclusionParams.useInclusion !== undefined) inc.useInclusion = Boolean(inclusionParams.useInclusion)
            }
        } else {
            material.userData._gemInclusions.hasInclusions = false
            material.transmissionMode = 2
            material.refractionSamplerMap = null
        }

        material.needsUpdate = true
        material.setDirty?.()
        gemRefraction.setDirty?.()
        return true
    }

    /**
     * Apply physical metal PBR parameters + extensions (`AnisotropyPlugin`, `ThinFilmLayerPlugin`, `ClearcoatTintPlugin`).
     */
    applyMetalOptics(viewer, material, { colorHex = null, metalControls = {}, envIntensity = 1.0 } = {}) {
        if (!material || material.isDiamondMaterial) return false
        let dirty = false
        let needsRecompile = false

        const setNum = (key, val) => {
            if (key in material && material[key] !== val) {
                material[key] = val
                dirty = true
            }
        }

        if (colorHex) {
            const nextColor = new Color(colorHex)
            if (!material.color.equals(nextColor)) {
                material.color.copy(nextColor)
                dirty = true
            }
        }
        if (metalControls.metalness !== undefined) setNum('metalness', clamp(Number(metalControls.metalness), 0, 1))
        if (metalControls.roughness !== undefined) setNum('roughness', clamp(Number(metalControls.roughness), 0, 1))
        if (metalControls.clearcoat !== undefined) setNum('clearcoat', clamp(Number(metalControls.clearcoat), 0, 1))
        if (metalControls.clearcoatRoughness !== undefined) setNum('clearcoatRoughness', clamp(Number(metalControls.clearcoatRoughness), 0, 1))
        if (metalControls.ior !== undefined) setNum('ior', clamp(Number(metalControls.ior), 1.0, 3.0))
        if (metalControls.reflectivity !== undefined) setNum('reflectivity', clamp(Number(metalControls.reflectivity), 0, 1))
        if (metalControls.sheen !== undefined) setNum('sheen', clamp(Number(metalControls.sheen), 0, 1))
        if (metalControls.sheenRoughness !== undefined) setNum('sheenRoughness', clamp(Number(metalControls.sheenRoughness), 0, 1))

        if (metalControls.envIntensity !== undefined) {
            setNum('envMapIntensity', clamp(Number(metalControls.envIntensity), 0, 5))
        } else if (envIntensity !== undefined) {
            setNum('envMapIntensity', clamp(Number(envIntensity), 0, 5))
        }

        // AnisotropyPlugin (brushed directional sheen)
        const anisoPlugin = viewer?.getPluginByType?.('AnisotropyPlugin')
        if (anisoPlugin) {
            const wasAniso = Boolean(material.userData?._isAnisotropic)
            if (metalControls.anisotropyEnabled) {
                if (!wasAniso) {
                    anisoPlugin.makeAnisotropic(material)
                    dirty = true
                    needsRecompile = true
                }
                if (material.userData?._isAnisotropic) {
                    const nextFactor = clamp(Number(metalControls.anisotropyFactor ?? 0.6), -1, 1)
                    const nextNoise = clamp(Number(metalControls.anisotropyNoise ?? 0.15), 0, 2)
                    const nextDir = clamp(Number(metalControls.anisotropyDirection ?? 0.0), 0, 1)
                    if (
                        material.userData._anisotropyFactor !== nextFactor ||
                        material.userData._anisotropyNoise !== nextNoise ||
                        material.userData._anisotropyDirection !== nextDir
                    ) {
                        material.userData._anisotropyFactor = nextFactor
                        material.userData._anisotropyNoise = nextNoise
                        material.userData._anisotropyDirection = nextDir
                        material.userData._anisotropyDirectionMode = 'CONSTANT'
                        dirty = true
                    }
                }
            } else if (wasAniso) {
                material.userData._isAnisotropic = false
                dirty = true
                needsRecompile = true
            }
        }

        // ThinFilmLayerPlugin (iridescent micro-film)
        const thinFilmPlugin = viewer?.getPluginByType?.('ThinFilmLayerPlugin')
        if (thinFilmPlugin) {
            const hadThin = Boolean(material.userData?._thinFilmLayer?.hasThinFilm)
            if (metalControls.thinFilmEnabled) {
                if (!hadThin) {
                    thinFilmPlugin.addThinFilmLayer(material)
                    dirty = true
                    needsRecompile = true
                }
                if (material.userData._thinFilmLayer) {
                    const nextFactor = clamp(Number(metalControls.thinFilmFactor ?? 0.3), 0, 1)
                    if (material.userData._thinFilmLayer.filmFactor !== nextFactor || !material.userData._thinFilmLayer.hasThinFilm) {
                        material.userData._thinFilmLayer.hasThinFilm = true
                        material.userData._thinFilmLayer.filmFactor = nextFactor
                        dirty = true
                    }
                }
            } else if (hadThin) {
                material.userData._thinFilmLayer.hasThinFilm = false
                dirty = true
                needsRecompile = true
            }
        }

        // ClearcoatTintPlugin (tinted top lacquer, active when clearcoat > 0)
        const ccTintPlugin = viewer?.getPluginByType?.('ClearcoatTintPlugin')
        if (ccTintPlugin) {
            const hasClearcoat = (material.clearcoat ?? 0) > 0
            const hadTint = Boolean(material.userData?._clearcoatTint?.enableTint)
            if (metalControls.clearcoatTintEnabled && hasClearcoat) {
                if (!hadTint) {
                    ccTintPlugin.addClearcoatTint(material)
                    dirty = true
                    needsRecompile = true
                }
                if (material.userData._clearcoatTint) {
                    const nextThick = clamp(Number(metalControls.clearcoatTintThickness ?? 0.15), -2, 5)
                    const nextIor = clamp(Number(metalControls.clearcoatTintIor ?? 1.5), 0.8, 2.5)
                    const nextTintHex = metalControls.clearcoatTintColor ? new Color(metalControls.clearcoatTintColor).getHex() : material.userData._clearcoatTint.tintColor
                    if (
                        material.userData._clearcoatTint.thickness !== nextThick ||
                        material.userData._clearcoatTint.ior !== nextIor ||
                        material.userData._clearcoatTint.tintColor !== nextTintHex
                    ) {
                        material.userData._clearcoatTint.enableTint = true
                        material.userData._clearcoatTint.thickness = nextThick
                        material.userData._clearcoatTint.ior = nextIor
                        material.userData._clearcoatTint.tintColor = nextTintHex
                        dirty = true
                    }
                }
            } else if (hadTint) {
                material.userData._clearcoatTint.enableTint = false
                dirty = true
                needsRecompile = true
            }
        }

        if (needsRecompile) {
            material.needsUpdate = true
        }
        if (dirty) {
            material.toneMapped = true
            material.setDirty?.()
        }
        return true
    }

    dispose() {}
}
