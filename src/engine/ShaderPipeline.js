/**
 * ShaderPipeline.js — Pure Three.js Material & Optical Controller (Aurum Studio 3D)
 *
 * Drives our ported `DiamondMaterial` (`DiamondShader.js`), `GemRefractionPass`
 * inclusions, and Three.js `MeshPhysicalMaterial` metals (anisotropy, iridescence, clearcoat).
 */
import { Color, MeshPhysicalMaterial } from 'three'
import { ensureMaterialInclusions, syncDiamondUniforms, DEFAULT_DIAMOND_BOOST as SHADER_BOOST } from './DiamondShader'

const clamp = (val, min, max) => Math.min(max, Math.max(min, val))

export const DEFAULT_DIAMOND_BOOST = [SHADER_BOOST.x, SHADER_BOOST.y, SHADER_BOOST.z]

export class ShaderPipeline {
    constructor() {
        this.initialized = true
    }

    /**
     * Apply optical parameters to a pure-Three `DiamondMaterial`.
     */
    applyDiamondOptics(material, advanced = {}, colorHex = null, sceneEnvIntensity = 1.0) {
        if (!material || !material.isDiamondMaterial) return false
        const p = (material.dmatParams = material.dmatParams || {})
        let dirty = false

        const setParam = (key, val) => {
            if (p[key] !== val) {
                p[key] = val
                dirty = true
            }
        }

        if (colorHex) {
            const nextColor = new Color(colorHex)
            const nextHex = `#${nextColor.getHexString()}`
            if (p.color !== nextHex || !material.uniforms.color.value.equals(nextColor)) {
                material.uniforms.color.value.copy(nextColor)
                p.color = nextHex
                dirty = true
            }
        }

        if (advanced.ior !== undefined) setParam('refractiveIndex', clamp(Number(advanced.ior), 0, 4))
        if (advanced.dispersion !== undefined) setParam('dispersion', clamp(Number(advanced.dispersion), 0, 0.1))
        if (advanced.bounces !== undefined) setParam('rayBounces', clamp(Math.round(Number(advanced.bounces)), 1, 16))
        if (advanced.absorption !== undefined) setParam('absorptionFactor', clamp(Number(advanced.absorption), 0, 30))
        if (advanced.reflectivity !== undefined) setParam('reflectivity', clamp(Number(advanced.reflectivity), 0, 2))
        if (advanced.transmission !== undefined) setParam('transmission', clamp(Number(advanced.transmission), 0, 1))
        if (advanced.gammaFactor !== undefined) setParam('gammaFactor', clamp(Number(advanced.gammaFactor), 0.1, 4))
        if (advanced.squashFactor !== undefined) setParam('squashFactor', clamp(Number(advanced.squashFactor), 0.5, 1.5))
        if (advanced.geometryFactor !== undefined) setParam('geometryFactor', clamp(Number(advanced.geometryFactor), 0.05, 1.5))

        const mult = advanced.sparkleBoost !== undefined ? Number(advanced.sparkleBoost) : 1.0
        const hasCustomBoost = advanced.boostR !== undefined || advanced.boostG !== undefined || advanced.boostB !== undefined
        const r = (advanced.boostR ?? DEFAULT_DIAMOND_BOOST[0]) * (hasCustomBoost ? 1 : mult)
        const g = (advanced.boostG ?? DEFAULT_DIAMOND_BOOST[1]) * (hasCustomBoost ? 1 : mult)
        const b = (advanced.boostB ?? DEFAULT_DIAMOND_BOOST[2]) * (hasCustomBoost ? 1 : mult)
        p.boostFactors = p.boostFactors || { x: r, y: g, z: b }
        if (
            Math.abs(p.boostFactors.x - r) > 1e-6 ||
            Math.abs(p.boostFactors.y - g) > 1e-6 ||
            Math.abs(p.boostFactors.z - b) > 1e-6
        ) {
            p.boostFactors = { x: r, y: g, z: b }
            material.uniforms?.boostFactors?.value?.set?.(r, g, b)
            dirty = true
        }

        if (advanced.diamondOrientedEnvMap !== undefined) {
            setParam('diamondOrientedEnvMap', advanced.diamondOrientedEnvMap ? 1 : 0)
        }
        if (advanced.envMapRotationOffset !== undefined) {
            setParam('envMapRotationOffset', clamp(Number(advanced.envMapRotationOffset), -Math.PI, Math.PI))
        }
        if (advanced.envMapRotationOffsetX !== undefined) {
            setParam('envMapRotationOffsetX', clamp(Number(advanced.envMapRotationOffsetX), -Math.PI, Math.PI))
        }
        if (advanced.envMapRotationOffsetY !== undefined) {
            setParam('envMapRotationOffsetY', clamp(Number(advanced.envMapRotationOffsetY), -Math.PI, Math.PI))
        }
        if (advanced.envMapRotationOffsetZ !== undefined) {
            setParam('envMapRotationOffsetZ', clamp(Number(advanced.envMapRotationOffsetZ), -Math.PI, Math.PI))
        }
        if (advanced.envMapIndex !== undefined) {
            setParam('envMapIndex', clamp(Math.round(Number(advanced.envMapIndex)), 0, 2))
        }

        const separate = advanced.separateEnvMapIntensity !== undefined ? Boolean(advanced.separateEnvMapIntensity) : true
        if (material.userData.separateEnvMapIntensity !== separate) {
            material.userData.separateEnvMapIntensity = separate
            dirty = true
        }
        if (separate) {
            if (advanced.envMapIntensity !== undefined) {
                setParam('envMapIntensity', clamp(Number(advanced.envMapIntensity), 0, 5))
            }
        } else {
            setParam('envMapIntensity', clamp(Number(sceneEnvIntensity ?? 1.0), 0, 5))
        }

        if (dirty) {
            syncDiamondUniforms(material)
        }
        return true
    }

    /**
     * Configure `GemRefractionPass` internal inclusions (`userData._gemInclusions`).
     */
    applyGemInclusions(viewer, material, inclusionParams = {}) {
        if (!viewer || !material?.isDiamondMaterial) return false
        const enabled = Boolean(inclusionParams.enabled)
        const wasEnabled = Boolean(material.userData._gemInclusions?.hasInclusions)

        if (!enabled && !wasEnabled) {
            return true
        }

        if (enabled) {
            ensureMaterialInclusions(material, inclusionParams, () => {
                syncDiamondUniforms(material)
                viewer?.setDirty?.()
            })
        } else if (material.userData._gemInclusions) {
            material.userData._gemInclusions.hasInclusions = false
            if (material.uniforms?.transmissionMode) material.uniforms.transmissionMode.value = 2
            if (material.uniforms?.refractionSamplerMap) material.uniforms.refractionSamplerMap.value = null
        }

        syncDiamondUniforms(material)
        viewer?.setDirty?.()
        return true
    }

    /**
     * Apply physical metal PBR parameters using Three.js `MeshPhysicalMaterial` native anisotropy,
     * iridescence (thin-film), clearcoat, and sheen.
     */
    applyMetalOptics(viewer, material, { colorHex = null, metalControls = {}, envIntensity = 1.0 } = {}) {
        if (!material || material.isDiamondMaterial) return false
        let dirty = false

        const setNum = (key, val) => {
            if (key in material && material[key] !== val) {
                material[key] = val
                dirty = true
            }
        }

        if (colorHex) {
            const nextColor = new Color(colorHex)
            if (material.color && !material.color.equals(nextColor)) {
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

        if (material.isMeshPhysicalMaterial || material instanceof MeshPhysicalMaterial) {
            if (metalControls.anisotropyEnabled) {
                setNum('anisotropy', clamp(Math.abs(Number(metalControls.anisotropyFactor ?? 0.6)), 0, 1))
                setNum('anisotropyRotation', clamp(Number(metalControls.anisotropyDirection ?? 0.0) * Math.PI * 2, 0, Math.PI * 2))
            } else if ('anisotropy' in material && material.anisotropy !== 0) {
                setNum('anisotropy', 0)
            }

            if (metalControls.thinFilmEnabled) {
                setNum('iridescence', clamp(Number(metalControls.thinFilmFactor ?? 0.3), 0, 1))
                setNum('iridescenceIOR', 1.35)
            } else if ('iridescence' in material && material.iridescence !== 0) {
                setNum('iridescence', 0)
            }

            const hasClearcoat = (material.clearcoat ?? 0) > 0
            if (metalControls.clearcoatTintEnabled && hasClearcoat) {
                const tintCol = metalControls.clearcoatTintColor ? new Color(metalControls.clearcoatTintColor) : new Color('#ffffff')
                if (material.sheenColor && !material.sheenColor.equals(tintCol)) {
                    material.sheenColor.copy(tintCol)
                    dirty = true
                }
                setNum('sheen', Math.max(material.sheen || 0, 0.35))
            }
        }

        if (dirty) {
            material.toneMapped = true
            material.needsUpdate = true
            viewer?.setDirty?.()
        }
        return true
    }

    dispose() {}
}
