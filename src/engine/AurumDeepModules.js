/**
 * AurumDeepModules.js — Deep Pure Three.js Re-implementation of Advanced Engine Subsystems
 *
 * Standalone module housing deep optical extensions, temporal/screen-space render passes,
 * camera parallax controls, CAD ring volume/weight physics, and configurator token solvers.
 * Zero external proprietary dependencies; every existing studio file remains untouched.
 */
import {
    BackSide,
    Color,
    DataTexture,
    DepthTexture,
    DoubleSide,
    FloatType,
    FrontSide,
    HalfFloatType,
    LinearFilter,
    LinearSRGBColorSpace,
    Matrix3,
    Matrix4,
    Mesh,
    NearestFilter,
    OrthographicCamera,
    PlaneGeometry,
    RGBAFormat,
    Scene,
    ShaderChunk,
    ShaderMaterial,
    UnsignedByteType,
    Vector2,
    Vector3,
    Vector4,
    WebGLRenderTarget,
} from 'three'

// ---------------------------------------------------------------------------
// 0. Shared GLSL Helpers & Multi-Extension Three.js Material Composer
// ---------------------------------------------------------------------------

export const GLSL_NOISE_HELPERS = /* glsl */ `
#ifndef AURUM_NOISE_HELPERS
#define AURUM_NOISE_HELPERS
#ifndef PI
#define PI 3.141592653589793
#endif
float random(const in float co) {
    return fract(sin(co * 12.9898) * 43758.5453);
}
float random2(const in vec2 n, const in float seed) {
    return fract(sin(dot(n.xy + seed, vec2(12.9898, 78.233))) * 43758.5453);
}
float random3(vec3 v) {
    v = fract(v * 443.8975);
    v += dot(v, v.yzx + 19.19);
    return fract((v.x + v.y) * v.z);
}
float interleavedGradientNoise(const in vec2 fragCoord, const in float seed) {
    vec3 magic = vec3(0.06711056, 0.00583715, 52.9829189);
    return fract(magic.z * fract(dot(fragCoord.xy + seed * vec2(2.083, 4.867), magic.xy)));
}
vec3 hash3(vec2 p) {
    vec3 q = vec3(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)), dot(p, vec2(419.2, 371.9)));
    return fract(sin(q) * 43758.5453);
}
#endif
`

export const GLSL_CAMERA_HELPERS = /* glsl */ `
#ifndef AURUM_CAMERA_HELPERS
#define AURUM_CAMERA_HELPERS
#ifndef USE_TRANSMISSION
uniform mat4 projectionMatrix;
#endif
vec3 viewToScreen(const in vec3 pos) {
    vec4 projected = projectionMatrix * vec4(pos, 1.0);
    return vec3(0.5 + 0.5 * projected.xy / projected.w, projected.w);
}
vec4 viewToScreen3(const in vec3 pos) {
    vec4 projected = projectionMatrix * vec4(pos, 1.0);
    projected.z = pos.z;
    projected.w = 1.0 / projected.w;
    projected.xyz *= projected.w;
    projected.xy = 0.5 + 0.5 * projected.xy;
    return projected;
}
#endif
`

export const GLSL_DEPTH_UNPACK_HELPERS = /* glsl */ `
#ifndef AURUM_DEPTH_UNPACK
#define AURUM_DEPTH_UNPACK
uniform sampler2D tNormalDepth;
uniform vec2 cameraNearFar;
uniform mat4 projection;
float unpack16(vec2 value) {
    return (value.x * 0.9961089494163424 + value.y * 0.0038910505836575876);
}
float getDepth(const in vec2 uv) {
    vec4 texel = texture2D(tNormalDepth, uv);
    return pow(unpack16(texel.xy), 2.0);
}
float depthToViewZ(const in float depth) {
    return mix(-cameraNearFar.x, -cameraNearFar.y, depth);
}
vec3 unpackOctNormal(vec2 enc) {
    vec2 fenc = enc * 4.0 - 2.0;
    float f = dot(fenc, fenc);
    float g = sqrt(max(0.0, 1.0 - f / 4.0));
    return vec3(fenc * g, 1.0 - f / 2.0);
}
vec3 getViewNormal(const in vec2 uv) {
    return normalize(unpackOctNormal(texture2D(tNormalDepth, uv).zw));
}
void getDepthNormal(const in vec2 uv, out float depth, out vec3 normal) {
    vec4 texel = texture2D(tNormalDepth, uv);
    depth = pow(unpack16(texel.xy), 2.0);
    normal = normalize(unpackOctNormal(texel.zw));
}
vec3 screenToView(const in vec2 uv, const in float viewZ) {
    vec2 uv_ = 2.0 * uv - 1.0;
    float xe = -(uv_.x + projection[2][0]) * viewZ / projection[0][0];
    float ye = -(uv_.y + projection[2][1]) * viewZ / projection[1][1];
    return vec3(xe, ye, viewZ);
}
#endif
`

export const GLSL_VORONOI_HSV = /* glsl */ `
#ifndef AURUM_VORONOI_HSV
#define AURUM_VORONOI_HSV
float voronoise(in vec2 p, float u, float v) {
    float k = 1.0 + 63.0 * pow(max(0.0, 1.0 - v), 6.0);
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 a = vec2(0.0, 0.0);
    for (int y = -2; y <= 2; y++) {
        for (int x = -2; x <= 2; x++) {
            vec2 g = vec2(float(x), float(y));
            vec3 o = hash3(i + g) * vec3(u, u, 1.0);
            vec2 d = g - f + o.xy;
            float w = pow(max(0.0, 1.0 - smoothstep(0.0, 1.414, length(d))), k);
            a += vec2(o.z * w, w);
        }
    }
    return a.x / max(a.y, 1e-5);
}
vec3 voronoise3(vec2 p, float u, float v) {
    return vec3(
        voronoise(p, u, v),
        voronoise(p + vec2(0.435, 0.23), u, v),
        voronoise(p - vec2(0.83, 0.45), u, v)
    );
}
vec3 hsv2rgb(vec3 c) {
    vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
    vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
    return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}
#endif
`

export const GLSL_SSRT_RAYMARCH = /* glsl */ `
#ifndef AURUM_SSRT_RAYMARCH
#define AURUM_SSRT_RAYMARCH
float getDepthViewZ(const in vec2 uv) {
    return depthToViewZ(getDepth(uv));
}
void _traceRaySteps(in vec4 rayOrigin, in vec4 rayDir, in float tolerance, inout vec3 state, in int loopMax, in float invSteps) {
    for (int i = 0; i < 8; i++) {
        vec4 sampleUv = rayOrigin + rayDir * state.y;
        float d = getDepthViewZ(sampleUv.xy);
        d = sampleUv.z / sampleUv.w - d;
        float stepActive = step(float(i), float(loopMax) - 0.5);
        if (stepActive > 0.5 && abs(d + tolerance) < tolerance) {
            float hit = clamp(state.x / (state.x - d), 0.0, 1.0) - 1.0;
            hit = state.y + hit * invSteps;
            state.z = min(state.z, hit);
        }
        state.x = mix(state.x, d, stepActive);
        state.y += invSteps * stepActive;
    }
}
vec3 traceScreenRay(in vec3 rayOriginView, in vec3 rayDirView, in float tolerance, inout vec3 state, in int stepCount) {
    vec4 rayOrigin = viewToScreen3(rayOriginView);
    vec3 rayEndView = rayOriginView + rayDirView;
    vec4 rayDir = viewToScreen3(rayEndView);
    vec2 clampEnd = clamp(rayDir.xy, vec2(0.0), vec2(1.0));
    vec2 corr = abs(rayDir.xy - clampEnd);
    corr = (step(0.01, corr) * corr / (abs(clampEnd - rayOrigin.xy) + 0.01)) + 1.0;
    float corrScale = 1.0 / min(max(corr.y, corr.x), 10.0);
    rayDir = rayDir - rayOrigin;
    rayDir.xyw *= corrScale;
    float invSteps = 1.0 / float(stepCount);
    float tol = tolerance * 0.125;
    _traceRaySteps(rayOrigin, rayDir, tol, state, stepCount, invSteps);
    if (stepCount > 8 && state.z > 0.98) _traceRaySteps(rayOrigin, rayDir, tol, state, stepCount - 8, invSteps);
    if (stepCount > 16 && state.z > 0.98) _traceRaySteps(rayOrigin, rayDir, tol, state, stepCount - 16, invSteps);
    vec4 sampleUv = rayOrigin + rayDir * state.z;
    sampleUv.z /= sampleUv.w;
    state.z = state.z < 0.999 ? state.z : 9999999.0;
    return sampleUv.xyz;
}
#endif
`

function replaceOrPrepend(src, marker, snippet, mode = 'prepend') {
    if (!src.includes(marker)) return src
    if (mode === 'replaceAll') return src.split(marker).join(snippet)
    if (mode === 'replace') return src.replace(marker, snippet)
    if (mode === 'append') return src.replace(marker, `${marker}\n${snippet}`)
    return src.replace(marker, `${snippet}\n${marker}`)
}

/**
 * Compose one or more Aurum material extensions onto any Three.js MeshStandardMaterial / MeshPhysicalMaterial.
 */
export function registerAurumMaterialExtensions(material, extensions = []) {
    if (!material || !extensions?.length) return material
    const prevList = Array.isArray(material.userData._aurumExtensions) ? material.userData._aurumExtensions : []
    const merged = [...prevList]
    for (const ext of extensions) {
        if (ext && !merged.includes(ext)) merged.push(ext)
    }
    material.userData._aurumExtensions = merged

    if (!material.userData._aurumExtBound) {
        material.userData._aurumExtBound = true
        const prevCompile = material.onBeforeCompile
        const prevCacheKey = material.customProgramCacheKey

        material.onBeforeCompile = (shader, renderer) => {
            if (typeof prevCompile === 'function') prevCompile.call(material, shader, renderer)
            const list = material.userData._aurumExtensions || []
            for (const ext of list) {
                if (typeof ext.isCompatible === 'function' && !ext.isCompatible(material)) continue
                if (ext.extraUniforms) {
                    for (const [k, u] of Object.entries(ext.extraUniforms)) {
                        if (!shader.uniforms[k]) shader.uniforms[k] = u
                    }
                }
                if (typeof ext.parsVertexSnippet === 'function') {
                    const vs = ext.parsVertexSnippet(shader, material)
                    if (vs) shader.vertexShader = replaceOrPrepend(shader.vertexShader, 'void main() {', vs, 'prepend')
                }
                if (typeof ext.parsFragmentSnippet === 'function') {
                    const fs = ext.parsFragmentSnippet(shader, material)
                    if (fs) shader.fragmentShader = replaceOrPrepend(shader.fragmentShader, 'void main() {', fs, 'prepend')
                }
                if (typeof ext.shaderExtender === 'function') {
                    ext.shaderExtender(shader, material, renderer)
                }
            }
        }

        material.customProgramCacheKey = () => {
            let key = typeof prevCacheKey === 'function' ? String(prevCacheKey.call(material) || '') : ''
            const list = material.userData._aurumExtensions || []
            for (const ext of list) {
                if (typeof ext.computeCacheKey === 'function') {
                    key += '|' + String(ext.computeCacheKey(material) || '')
                }
            }
            return key
        }
    }

    material.needsUpdate = true
    return material
}

// ---------------------------------------------------------------------------
// 1. Advanced PBR Surface Extensions (Anisotropy, Sparkle NoiseBump, ThinFilm,
//    ClearcoatTint, CustomBump, Triplanar UV, FragmentClipping, ParallaxPOM)
// ---------------------------------------------------------------------------

/**
 * Brushed/spun metal anisotropic GGX extension with micro-noise rotation jitter
 * and bent indirect IBL normal.
 */
export class AurumAnisotropyExtension {
    constructor(opts = {}) {
        this.enabled = opts.enabled ?? true
        this.uniforms = {
            aurumAnisoFactor: { value: opts.factor ?? 1.0 },
            aurumAnisoNoise: { value: opts.noise ?? 0.25 },
            aurumAnisoDirection: { value: opts.direction ?? 0.0 },
            aurumAnisoDirMap: { value: opts.directionMap ?? null },
            aurumAnisoUvTransform: { value: new Matrix3() },
            aurumFrameCount: { value: 0 },
        }
    }

    static ensureTangents(mesh) {
        const g = mesh?.geometry
        if (!g || !g.index || !g.attributes?.position || !g.attributes?.normal || !g.attributes?.uv) return false
        if (!g.attributes.tangent) g.computeTangents()
        return Boolean(g.attributes.tangent)
    }

    enableOnMaterial(material, opts = {}) {
        if (!material?.userData) return false
        material.userData._aurumAnisotropic = true
        material.userData._aurumAnisoFactor = opts.factor ?? 1.0
        material.userData._aurumAnisoNoise = opts.noise ?? 0.25
        material.userData._aurumAnisoDirection = opts.direction ?? 0.0
        material.userData._aurumAnisoDirMode = opts.mode ?? 'CONSTANT'
        material.userData._aurumAnisoDirMap = opts.directionMap ?? null
        registerAurumMaterialExtensions(material, [this])
        return true
    }

    isCompatible(mat) {
        return Boolean(mat?.isMeshStandardMaterial || mat?.isMeshPhysicalMaterial)
    }

    computeCacheKey(mat) {
        const u = mat?.userData
        return `aniso:${this.enabled ? 1 : 0}:${u?._aurumAnisotropic ? 1 : 0}:${u?._aurumAnisoDirMode || 'CONSTANT'}:${u?._aurumAnisoDirMap?.uuid || ''}`
    }

    syncMaterial(mat, frameCount = 0) {
        const u = mat?.userData
        if (!u?._aurumAnisotropic) return
        this.uniforms.aurumAnisoFactor.value = u._aurumAnisoFactor ?? 1.0
        this.uniforms.aurumAnisoNoise.value = u._aurumAnisoNoise ?? 0.0
        this.uniforms.aurumAnisoDirection.value = u._aurumAnisoDirection ?? 0.0
        this.uniforms.aurumFrameCount.value = frameCount
        const map = u._aurumAnisoDirMap?.isTexture ? u._aurumAnisoDirMap : null
        this.uniforms.aurumAnisoDirMap.value = map
        if (map) {
            map.updateMatrix()
            this.uniforms.aurumAnisoUvTransform.value.copy(map.matrix)
        }
    }

    shaderExtender(shader, mat) {
        if (!this.enabled || !mat?.userData?._aurumAnisotropic) return
        const modeStr = mat.userData._aurumAnisoDirMap ? (mat.userData._aurumAnisoDirMode || 'ROTATION') : 'CONSTANT'
        const texMode = modeStr === 'DIRECTION' ? 2 : modeStr === 'ROTATION' ? 1 : 0

        shader.defines = shader.defines || {}
        shader.defines.AURUM_ANISO_ENABLED = 1
        shader.defines.AURUM_ANISO_TEX_MODE = texMode
        shader.defines.USE_UV = ''

        shader.vertexShader = replaceOrPrepend(shader.vertexShader, '#include <uv_pars_vertex>', `
varying vec2 vAurumAnisoUv;
uniform mat3 aurumAnisoUvTransform;
#ifndef USE_TANGENT
attribute vec4 tangent;
#endif
varying vec3 vAurumTangent;
varying vec3 vAurumBitangent;
`)
        shader.vertexShader = replaceOrPrepend(shader.vertexShader, '#include <uv_vertex>', `
vAurumAnisoUv = (aurumAnisoUvTransform * vec3(uv, 1.0)).xy;
`)
        shader.vertexShader = replaceOrPrepend(shader.vertexShader, '#include <defaultnormal_vertex>', `
vAurumTangent = normalize(mat3(modelViewMatrix) * tangent.xyz);
vAurumBitangent = normalize(cross(transformedNormal, vAurumTangent) * tangent.w);
`, 'append')

        shader.fragmentShader = replaceOrPrepend(shader.fragmentShader, '#include <common>', `${GLSL_NOISE_HELPERS}
uniform float aurumAnisoFactor;
uniform float aurumAnisoNoise;
uniform float aurumAnisoDirection;
uniform sampler2D aurumAnisoDirMap;
uniform float aurumFrameCount;
varying vec2 vAurumAnisoUv;
varying vec3 vAurumTangent;
varying vec3 vAurumBitangent;
const float AURUM_MIN_ROUGHNESS = 0.05;
vec3 aurumIndirectAnisoBentNormal(const in vec3 normal, const in vec3 viewDir, const in float roughness, const in vec3 anisoT, const in vec3 anisoB) {
    vec3 aDir = aurumAnisoFactor >= 0.0 ? anisoB : anisoT;
    vec3 aTan = cross(aDir, viewDir);
    vec3 aNorm = cross(aTan, aDir);
    float bend = abs(aurumAnisoFactor) * saturate(5.0 * max(roughness, AURUM_MIN_ROUGHNESS));
    return normalize(mix(normal, aNorm, bend));
}
vec3 aurumBRDFGGXAniso(const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 f0, const in float f90, const in float roughness, const in vec3 anisoT, const in vec3 anisoB) {
    vec3 halfDir = normalize(lightDir + viewDir);
    float dotNL = saturate(dot(normal, lightDir));
    float dotNV = saturate(dot(normal, viewDir));
    float dotNH = saturate(dot(normal, halfDir));
    float dotVH = saturate(dot(viewDir, halfDir));
    float dotTV = dot(anisoT, viewDir);
    float dotBV = dot(anisoB, viewDir);
    float dotTL = dot(anisoT, lightDir);
    float dotBL = dot(anisoB, lightDir);
    float dotTH = dot(anisoT, halfDir);
    float dotBH = dot(anisoB, halfDir);
    float aspect = sqrt(1.0 - min(1.0 - AURUM_MIN_ROUGHNESS, abs(aurumAnisoFactor) * 0.9));
    if (aurumAnisoFactor > 0.0) aspect = 1.0 / aspect;
    float at = roughness * aspect;
    float ab = roughness / aspect;
    vec3 F = f0 + (vec3(f90) - f0) * pow(1.0 - dotVH, 5.0);
    float gv = dotNL * length(vec3(at * dotTV, ab * dotBV, dotNV));
    float gl = dotNV * length(vec3(at * dotTL, ab * dotBL, dotNL));
    float V = saturate(0.5 / max(gv + gl, 1e-6));
    float a2 = at * ab;
    vec3 dV = vec3(ab * dotTH, at * dotBH, a2 * dotNH);
    float d2 = dot(dV, dV);
    float D = (a2 / max(d2 * d2, 1e-6)) * a2 / PI;
    return F * (V * D);
}
`, 'append')

        let lightsFrag = ShaderChunk.lights_fragment_begin
        lightsFrag = replaceOrPrepend(lightsFrag, 'IncidentLight directLight;', `
float aRnd = (random2(vAurumAnisoUv, aurumFrameCount) - 0.5) * aurumAnisoNoise * material.roughness;
#if AURUM_ANISO_TEX_MODE < 2
#if AURUM_ANISO_TEX_MODE == 0
float aRot = saturate(aurumAnisoDirection);
#else
float aRot = texture2D(aurumAnisoDirMap, vAurumAnisoUv).r;
#endif
aRot = aRot * 2.0 * PI + aRnd;
vec2 aRot2 = vec2(sin(aRot), cos(aRot));
#else
vec2 aRot2 = normalize((texture2D(aurumAnisoDirMap, vAurumAnisoUv).rg * 2.0 - 1.0) + vec2(aRnd));
#endif
vec3 aurumAnisoT = normalize(vAurumTangent * aRot2.x + vAurumBitangent * aRot2.y);
aurumAnisoT = normalize(aurumAnisoT - normal * dot(aurumAnisoT, normal));
vec3 aurumAnisoB = normalize(cross(normal, aurumAnisoT));
`, 'prepend')
        shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', lightsFrag)
        shader.fragmentShader = shader.fragmentShader.replace(
            'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );',
            'reflectedLight.directSpecular += saturate(dot(geometryNormal, directLight.direction)) * directLight.color * aurumBRDFGGXAniso(directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularF90, material.roughness, aurumAnisoT, aurumAnisoB);'
        )

        let mapsFrag = ShaderChunk.lights_fragment_maps
        mapsFrag = `
#if defined( USE_ENVMAP )
vec3 aurumBentNormal = aurumIndirectAnisoBentNormal(geometryNormal, geometryViewDir, material.roughness, aurumAnisoT, aurumAnisoB);
#endif
` + mapsFrag
            .replace('getIBLIrradiance( geometryNormal )', 'getIBLIrradiance( aurumBentNormal )')
            .replace('getIBLRadiance( geometryViewDir, geometryNormal, material.roughness )', 'getIBLRadiance( geometryViewDir, aurumBentNormal, material.roughness )')
        shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_maps>', mapsFrag)
    }

    get extraUniforms() {
        return this.uniforms
    }
}

/**
 * Procedural Voronoi micro-flake / diamond-cut stardust / sandblasted bump extension.
 */
export class AurumNoiseBumpExtension {
    constructor(opts = {}) {
        this.enabled = opts.enabled ?? true
        this.uniforms = {
            noiseBumpParams: { value: new Vector2(...(opts.bumpNoiseParams ?? [0.5, 0.5])) },
            noiseBumpScale: { value: opts.bumpScale ?? 0.05 },
            noiseBumpFlakeScale: { value: opts.flakeScale ?? 800 },
            noiseFlakeClamp: { value: opts.flakeClamp ?? 1.0 },
            noiseFlakeRadius: { value: opts.flakeRadius ?? 0.3 },
            flakeParams: { value: new Vector4(...(opts.flakeParams ?? [0.05, 1.0, 3.0, 0.4])) },
            flakeFallOffParams: { value: new Vector3(...(opts.flakeFallOffParams ?? [0, 1, 0])) },
            useColorFlakes: { value: Boolean(opts.useColorFlakes) },
        }
    }

    enableOnMaterial(material, opts = {}) {
        if (!material?.userData) return false
        material.userData._aurumNoiseBump = {
            hasBump: true,
            bumpNoiseParams: opts.bumpNoiseParams ?? [0.5, 0.5],
            bumpScale: opts.bumpScale ?? 0.05,
            flakeScale: opts.flakeScale ?? 800,
            flakeClamp: opts.flakeClamp ?? 1.0,
            flakeRadius: opts.flakeRadius ?? 0.3,
            useColorFlakes: Boolean(opts.useColorFlakes),
            flakeParams: new Vector4(...(opts.flakeParams ?? [0.05, 1.0, 3.0, 0.4])),
            flakeFallOffParams: new Vector3(...(opts.flakeFallOffParams ?? [0, 1, 0])),
        }
        registerAurumMaterialExtensions(material, [this])
        return true
    }

    isCompatible(mat) {
        return Boolean(mat?.isMeshStandardMaterial || mat?.isMeshPhysicalMaterial)
    }

    computeCacheKey(mat) {
        return `nb:${this.enabled ? 1 : 0}:${mat?.userData?._aurumNoiseBump?.hasBump ? 1 : 0}`
    }

    parsFragmentSnippet(shader, mat) {
        if (!this.enabled || !mat?.userData?._aurumNoiseBump?.hasBump) return ''
        return `${GLSL_NOISE_HELPERS}
#ifndef AURUM_VORONOI_F1
#define AURUM_VORONOI_F1
float aurumVoronoiF1(in vec2 coord, in float randomness, in float flakeClamp, in float flakeRadius, inout vec3 outColor) {
    vec2 cellPosition = floor(coord);
    vec2 localPosition = coord - cellPosition;
    float minDistance = 8.0;
    vec2 targetOffset = vec2(0.0);
    for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
            vec2 cellOffset = vec2(float(i), float(j));
            vec2 pointPosition = cellOffset + hash3(cellPosition + cellOffset).xy * randomness;
            float distToPoint = distance(pointPosition, localPosition);
            if (distToPoint < minDistance) {
                targetOffset = cellOffset;
                minDistance = distToPoint;
            }
        }
    }
    float dist = step(flakeRadius, minDistance);
    outColor = hash3(cellPosition + hash3(cellPosition + targetOffset).xy * randomness + targetOffset);
    vec3 outColor1 = minDistance < flakeRadius ? outColor : vec3(0.5, 0.5, 1.0);
    float outDist = mix(dist, minDistance, flakeClamp);
    outColor = mix(outColor1, outColor, flakeClamp);
    return outDist;
}
#endif
uniform vec2 noiseBumpParams;
uniform float noiseBumpScale;
uniform float noiseBumpFlakeScale;
uniform float noiseFlakeClamp;
uniform float noiseFlakeRadius;
uniform bool useColorFlakes;
uniform vec4 flakeParams;
uniform vec3 flakeFallOffParams;
vec3 perturbNormalArb_nb(vec3 surfPos, vec3 surfNorm, vec2 dHdxy, float faceDir) {
    vec3 vSigmaX = normalize(dFdx(surfPos));
    vec3 vSigmaY = normalize(dFdy(surfPos));
    vec3 R1 = cross(vSigmaY, surfNorm);
    vec3 R2 = cross(surfNorm, vSigmaX);
    float fDet = dot(vSigmaX, R1) * faceDir;
    vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
    return normalize(abs(fDet) * surfNorm - vGrad);
}
`
    }

    shaderExtender(shader, mat) {
        const cfg = mat?.userData?._aurumNoiseBump
        if (!this.enabled || !cfg?.hasBump) return
        shader.defines = shader.defines || {}
        shader.defines.USE_UV = ''

        this.uniforms.noiseBumpParams.value.fromArray(cfg.bumpNoiseParams)
        this.uniforms.noiseBumpScale.value = cfg.bumpScale
        this.uniforms.noiseBumpFlakeScale.value = cfg.flakeScale
        this.uniforms.noiseFlakeClamp.value = cfg.flakeClamp
        this.uniforms.noiseFlakeRadius.value = cfg.flakeRadius
        this.uniforms.flakeParams.value.copy(cfg.flakeParams)
        this.uniforms.flakeFallOffParams.value.copy(cfg.flakeFallOffParams)
        this.uniforms.useColorFlakes.value = cfg.useColorFlakes

        shader.fragmentShader = replaceOrPrepend(shader.fragmentShader, '#include <metalnessmap_fragment>', `
{
    vec3 nbOutColor = vec3(0.5);
    float distFac = length(vViewPosition.xyz);
    vec2 uvMod = noiseBumpFlakeScale * noiseBumpParams.xy * vUv;
    float voronoiDist = clamp(aurumVoronoiF1(uvMod, 1.0, noiseFlakeClamp, noiseFlakeRadius, nbOutColor), 0.0, 1.0);
    roughnessFactor = mix(roughnessFactor, flakeParams.x, 1.0 - voronoiDist);
    metalnessFactor = mix(metalnessFactor, flakeParams.y, 1.0 - voronoiDist);
    vec2 cellPos_ = floor(uvMod);
    vec3 flakeColRGB = useColorFlakes ? hash3(cellPos_) : vec3(1.0);
    float fallOff_ = mix(1.0, 1.0 / (1.0 + flakeFallOffParams.y * distFac + flakeFallOffParams.z * distFac * distFac), flakeFallOffParams.x);
    diffuseColor.rgb *= mix(vec3(1.0), flakeParams.z * flakeColRGB * fallOff_, vec3(1.0 - voronoiDist));
}
`, 'append')

        shader.fragmentShader = replaceOrPrepend(shader.fragmentShader, '#include <normal_fragment_maps>', `
{
    vec3 nbNormCol = vec3(0.5);
    vec2 uvModN = noiseBumpFlakeScale * noiseBumpParams.xy * vUv;
    aurumVoronoiF1(uvModN, 1.0, noiseFlakeClamp, noiseFlakeRadius, nbNormCol);
    normal = perturbNormalArb_nb(-vViewPosition, normal, (2.0 * nbNormCol.xy - 1.0) * noiseBumpScale, faceDirection);
}
`, 'append')
    }

    get extraUniforms() {
        return this.uniforms
    }
}

/**
 * Dual-layer iridescent PVD / rhodium / soap-film HSV interference extension.
 */
export class AurumThinFilmExtension {
    constructor(opts = {}) {
        this.enabled = opts.enabled ?? true
        this.uniforms = {
            thinBaseLayerFactors: { value: new Vector4(...(opts.baseLayerFactors ?? [0.3, 0.6, 1.0, 0.9])) },
            thinNoiseLayerFactors: { value: new Vector4(...(opts.noiseLayerFactors ?? [0.7, 0.5, 0.9, 0.7])) },
            thinColorNoiseParams: { value: new Vector4(...(opts.colorNoiseParams ?? [0.5, 0.5, 0.5, 0.7])) },
            thinFilmFactor: { value: opts.filmFactor ?? 0.3 },
        }
    }

    enableOnMaterial(material, opts = {}) {
        if (!material?.userData) return false
        material.userData._aurumThinFilm = {
            hasThinFilm: true,
            baseLayerFactors: opts.baseLayerFactors ?? [0.3, 0.6, 1.0, 0.9],
            noiseLayerFactors: opts.noiseLayerFactors ?? [0.7, 0.5, 0.9, 0.7],
            colorNoiseParams: opts.colorNoiseParams ?? [0.5, 0.5, 0.5, 0.7],
            filmFactor: opts.filmFactor ?? 0.3,
        }
        registerAurumMaterialExtensions(material, [this])
        return true
    }

    isCompatible(mat) {
        return Boolean(mat?.isMeshStandardMaterial || mat?.isMeshPhysicalMaterial)
    }

    computeCacheKey(mat) {
        return `tf:${this.enabled ? 1 : 0}:${mat?.userData?._aurumThinFilm?.hasThinFilm ? 1 : 0}`
    }

    parsFragmentSnippet(shader, mat) {
        if (!this.enabled || !mat?.userData?._aurumThinFilm?.hasThinFilm) return ''
        return `${GLSL_NOISE_HELPERS}${GLSL_VORONOI_HSV}
uniform vec4 thinBaseLayerFactors;
uniform vec4 thinNoiseLayerFactors;
uniform vec4 thinColorNoiseParams;
uniform float thinFilmFactor;
`
    }

    shaderExtender(shader, mat) {
        const tf = mat?.userData?._aurumThinFilm
        if (!this.enabled || !tf?.hasThinFilm) return
        this.uniforms.thinBaseLayerFactors.value.fromArray(tf.baseLayerFactors)
        this.uniforms.thinNoiseLayerFactors.value.fromArray(tf.noiseLayerFactors)
        this.uniforms.thinColorNoiseParams.value.fromArray(tf.colorNoiseParams)
        this.uniforms.thinFilmFactor.value = tf.filmFactor
        shader.defines = shader.defines || {}
        shader.defines.USE_UV = ''

        shader.fragmentShader = replaceOrPrepend(shader.fragmentShader, '#include <normal_fragment_maps>', `
{
    vec3 incident = normalize(vViewPosition.xyz);
    float hWeight = 1.0 - max(0.0, dot(normal, incident));
    vec3 noiseV = voronoise3(vUv.xy * thinColorNoiseParams.xy * 60.0, thinColorNoiseParams.z, thinColorNoiseParams.w);
    float hWeight2 = 1.0 - max(0.0, dot(normalize(noiseV), incident));
    vec3 film = hsv2rgb(vec3(fract(hWeight + thinBaseLayerFactors.x), thinBaseLayerFactors.y, thinBaseLayerFactors.z)) * thinBaseLayerFactors.a;
    vec3 film2 = hsv2rgb(vec3(fract(hWeight2 + thinNoiseLayerFactors.x), thinNoiseLayerFactors.y, thinNoiseLayerFactors.z)) * thinNoiseLayerFactors.a;
    film = (film + film2) / max(thinBaseLayerFactors.a + thinNoiseLayerFactors.a, 1e-4);
    diffuseColor.rgb = mix(diffuseColor.rgb, film, thinFilmFactor);
}
`, 'append')
    }

    get extraUniforms() {
        return this.uniforms
    }
}

/**
 * Optical Beer-Lambert clearcoat/enamel tint extension using view refraction inside clearcoat IOR.
 */
export class AurumClearcoatTintExtension {
    constructor(opts = {}) {
        this.enabled = opts.enabled ?? true
        this.uniforms = {
            ccTintColor: { value: new Color(opts.tintColor ?? 0xffffff) },
            ccThickness: { value: opts.thickness ?? 0.1 },
            ccIor: { value: opts.ior ?? 1.5 },
        }
    }

    enableOnMaterial(material, opts = {}) {
        if (!material?.userData) return false
        material.userData._aurumClearcoatTint = {
            enableTint: true,
            tintColor: new Color(opts.tintColor ?? 0xffffff),
            thickness: opts.thickness ?? 0.15,
            ior: opts.ior ?? 1.5,
        }
        registerAurumMaterialExtensions(material, [this])
        return true
    }

    isCompatible(mat) {
        return Boolean(mat?.isMeshPhysicalMaterial && (mat.clearcoat || 0) > 0)
    }

    computeCacheKey(mat) {
        return `cct:${this.enabled ? 1 : 0}:${mat?.userData?._aurumClearcoatTint?.enableTint ? 1 : 0}:${(mat?.clearcoat || 0) > 0 ? 1 : 0}`
    }

    parsFragmentSnippet(shader, mat) {
        if (!this.enabled || !mat?.userData?._aurumClearcoatTint?.enableTint || !(mat.clearcoat > 0)) return ''
        return `
uniform vec3 ccTintColor;
uniform float ccThickness;
uniform float ccIor;
vec3 aurumClearcoatTint(const in float dotNV, const in float dotNL, const in float clearcoat) {
    vec3 tint = (ccThickness > 0.0 ? 1.0 - ccTintColor : ccTintColor);
    tint = exp(tint * -(ccThickness * ((dotNL + dotNV) / max(dotNL * dotNV, 1e-3))));
    return mix(vec3(1.0), tint, clearcoat);
}
`
    }

    shaderExtender(shader, mat) {
        const cfg = mat?.userData?._aurumClearcoatTint
        if (!this.enabled || !cfg?.enableTint || !(mat.clearcoat > 0)) return
        this.uniforms.ccTintColor.value.copy(cfg.tintColor)
        this.uniforms.ccThickness.value = cfg.thickness
        this.uniforms.ccIor.value = cfg.ior

        const dotNeedle = 'float dotNVcc = saturate( dot( geometryClearcoatNormal, geometryViewDir ) );'
        const outNeedle = 'outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;'
        shader.fragmentShader = replaceOrPrepend(
            shader.fragmentShader,
            dotNeedle,
            'float dotNVcc = saturate( dot( geometryClearcoatNormal, -refract(geometryViewDir, geometryClearcoatNormal, 1.0 / ccIor) ) );',
            'replace'
        )
        shader.fragmentShader = replaceOrPrepend(
            shader.fragmentShader,
            outNeedle,
            'outgoingLight *= aurumClearcoatTint(dotNVcc, dotNVcc, material.clearcoat);',
            'prepend'
        )
    }

    get extraUniforms() {
        return this.uniforms
    }
}

/**
 * 16-tap B-spline bicubic heightfield bump map extension.
 */
export class AurumCustomBumpExtension {
    constructor(opts = {}) {
        this.enabled = opts.enabled ?? true
        this.bicubic = opts.bicubic ?? true
        this.uniforms = {
            customBumpMap: { value: opts.map ?? null },
            customBumpScale: { value: opts.scale ?? 0.002 },
            customBumpUvTransform: { value: new Matrix3() },
        }
    }

    enableOnMaterial(material, map, scale = 0.002) {
        if (!material?.userData) return false
        material.userData._aurumCustomBump = { hasCustomBump: true, map, scale }
        registerAurumMaterialExtensions(material, [this])
        return true
    }

    computeCacheKey(mat) {
        const cfg = mat?.userData?._aurumCustomBump
        return `cb:${this.enabled ? 1 : 0}:${this.bicubic ? 1 : 0}:${cfg?.hasCustomBump ? 1 : 0}:${cfg?.map?.uuid || ''}`
    }

    parsFragmentSnippet(shader, mat) {
        const cfg = mat?.userData?._aurumCustomBump
        if (!this.enabled || !cfg?.hasCustomBump || !cfg.map) return ''
        return `
#define AURUM_CB_BICUBIC ${this.bicubic ? 1 : 0}
vec4 cubic_cb(float v) {
    vec4 n = vec4(1.0, 2.0, 3.0, 4.0) - v;
    vec4 s = n * n * n;
    float x = s.x;
    float y = s.y - 4.0 * s.x;
    float z = s.z - 4.0 * s.y + 6.0 * s.x;
    float w = 6.0 - x - y - z;
    return vec4(x, y, z, w) * (1.0 / 6.0);
}
vec4 textureBicubic_cb(sampler2D smp, vec2 texCoords) {
    vec2 texSize = vec2(textureSize(smp, 0));
    vec2 invTexSize = 1.0 / max(texSize, vec2(1.0));
    texCoords = texCoords * texSize - 0.5;
    vec2 fxy = fract(texCoords);
    texCoords -= fxy;
    vec4 xc = cubic_cb(fxy.x);
    vec4 yc = cubic_cb(fxy.y);
    vec4 c = texCoords.xxyy + vec2(-0.5, 1.5).xyxy;
    vec4 s = vec4(xc.xz + xc.yw, yc.xz + yc.yw);
    vec4 offset = (c + vec4(xc.yw, yc.yw) / s) * invTexSize.xxyy;
    vec4 s0 = texture2D(smp, offset.xz);
    vec4 s1 = texture2D(smp, offset.yz);
    vec4 s2 = texture2D(smp, offset.xw);
    vec4 s3 = texture2D(smp, offset.yw);
    return mix(mix(s3, s2, s.x / (s.x + s.y)), mix(s1, s0, s.x / (s.x + s.y)), s.z / (s.z + s.w));
}
varying vec2 vAurumCustomBumpUv;
uniform sampler2D customBumpMap;
uniform float customBumpScale;
vec2 dHdxy_fwd_cb() {
    vec2 dSTdx = dFdx(vAurumCustomBumpUv);
    vec2 dSTdy = dFdy(vAurumCustomBumpUv);
#if AURUM_CB_BICUBIC > 0
    float Hll = customBumpScale * textureBicubic_cb(customBumpMap, vAurumCustomBumpUv).x;
    float dBx = customBumpScale * textureBicubic_cb(customBumpMap, vAurumCustomBumpUv + dSTdx).x - Hll;
    float dBy = customBumpScale * textureBicubic_cb(customBumpMap, vAurumCustomBumpUv + dSTdy).x - Hll;
#else
    float Hll = customBumpScale * texture2D(customBumpMap, vAurumCustomBumpUv).x;
    float dBx = customBumpScale * texture2D(customBumpMap, vAurumCustomBumpUv + dSTdx).x - Hll;
    float dBy = customBumpScale * texture2D(customBumpMap, vAurumCustomBumpUv + dSTdy).x - Hll;
#endif
    return vec2(dBx, dBy);
}
vec3 perturbNormalArb_cb(vec3 surfPos, vec3 surfNorm, vec2 dHdxy, float faceDir) {
    vec3 vSigmaX = normalize(dFdx(surfPos));
    vec3 vSigmaY = normalize(dFdy(surfPos));
    vec3 R1 = cross(vSigmaY, surfNorm);
    vec3 R2 = cross(surfNorm, vSigmaX);
    float fDet = dot(vSigmaX, R1) * faceDir;
    vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
    return normalize(abs(fDet) * surfNorm - vGrad);
}
`
    }

    shaderExtender(shader, mat) {
        const cfg = mat?.userData?._aurumCustomBump
        if (!this.enabled || !cfg?.hasCustomBump || !cfg.map) return
        this.uniforms.customBumpMap.value = cfg.map
        this.uniforms.customBumpScale.value = cfg.scale ?? 0.002
        cfg.map.updateMatrix?.()
        if (cfg.map.matrix) this.uniforms.customBumpUvTransform.value.copy(cfg.map.matrix)
        shader.defines = shader.defines || {}
        shader.defines.USE_UV = ''

        shader.vertexShader = replaceOrPrepend(shader.vertexShader, '#include <uv_pars_vertex>', `
varying vec2 vAurumCustomBumpUv;
uniform mat3 customBumpUvTransform;
`)
        shader.vertexShader = replaceOrPrepend(shader.vertexShader, '#include <uv_vertex>', `
vAurumCustomBumpUv = (customBumpUvTransform * vec3(uv, 1.0)).xy;
`)
        shader.fragmentShader = replaceOrPrepend(
            shader.fragmentShader,
            '#include <normal_fragment_maps>',
            'normal = perturbNormalArb_cb(-vViewPosition, normal, dHdxy_fwd_cb(), faceDirection);',
            'append'
        )
    }

    get extraUniforms() {
        return this.uniforms
    }
}

/**
 * Seamless 3-axis Triplanar UV Projection extension for world-space or local object space.
 */
export class AurumTriplanarExtension {
    constructor(opts = {}) {
        this.enabled = opts.enabled ?? true
        this.uniforms = {
            triplanarScale: { value: opts.scale ?? 1.0 },
            triplanarBlend: { value: opts.blend ?? 1.0 },
            triplanarOffset: { value: opts.offset ?? 0.0 },
            fixToObject: { value: Boolean(opts.fixToObject) },
        }
    }

    enableOnMaterial(material, opts = {}) {
        if (!material?.userData) return false
        material.userData._aurumTriplanar = {
            enable: true,
            scaleFactor: opts.scale ?? 1.0,
            blendFactor: opts.blend ?? 1.0,
            offsetFactor: opts.offset ?? 0.0,
            fixToObject: Boolean(opts.fixToObject),
        }
        registerAurumMaterialExtensions(material, [this])
        return true
    }

    computeCacheKey(mat) {
        const c = mat?.userData?._aurumTriplanar
        return `tri:${this.enabled ? 1 : 0}:${c?.enable ? 1 : 0}:${c?.fixToObject ? 1 : 0}`
    }

    shaderExtender(shader, mat) {
        const cfg = mat?.userData?._aurumTriplanar
        if (!this.enabled || !cfg?.enable) return
        this.uniforms.triplanarScale.value = cfg.scaleFactor
        this.uniforms.triplanarBlend.value = cfg.blendFactor
        this.uniforms.triplanarOffset.value = cfg.offsetFactor
        this.uniforms.fixToObject.value = cfg.fixToObject

        shader.vertexShader = replaceOrPrepend(shader.vertexShader, '#include <common>', `
#ifndef USE_TRANSMISSION
varying vec3 vTriWorldPosition;
varying vec3 vTriLocalPosition;
#endif
varying vec3 vTriWorldNormal;
varying vec3 vTriLocalNormal;
`)
        shader.vertexShader = replaceOrPrepend(shader.vertexShader, '#include <worldpos_vertex>', `
#ifndef USE_TRANSMISSION
vec4 triWorldPos_ = modelMatrix * vec4(transformed, 1.0);
vTriWorldPosition = triWorldPos_.xyz;
vTriLocalPosition = transformed;
#endif
vTriWorldNormal = normalize((modelMatrix * vec4(objectNormal, 0.0)).xyz);
vTriLocalNormal = objectNormal;
`, 'append')

        shader.fragmentShader = replaceOrPrepend(shader.fragmentShader, '#include <common>', `
#ifndef USE_TRANSMISSION
varying vec3 vTriWorldPosition;
varying vec3 vTriLocalPosition;
#endif
varying vec3 vTriWorldNormal;
varying vec3 vTriLocalNormal;
struct TriplanarUV { vec2 x; vec2 y; vec2 z; };
uniform float triplanarScale;
uniform float triplanarBlend;
uniform float triplanarOffset;
uniform bool fixToObject;
vec3 _triplanarPosition;
vec3 _triplanarNormal;
vec3 getTriplanarWeights(in vec3 position, in vec3 normal) {
    vec3 triW = clamp(abs(normal) - vec3(triplanarOffset), vec3(0.0), vec3(1.0));
    triW = pow(triW, vec3(triplanarBlend));
    return triW / max(triW.x + triW.y + triW.z, 1e-5);
}
TriplanarUV getTriplanarUV(in vec3 position, in vec3 normal) {
    TriplanarUV triUV;
    triUV.x = position.zy * triplanarScale;
    triUV.y = position.xz * triplanarScale;
    triUV.z = position.xy * triplanarScale;
    if (normal.x < 0.0) triUV.x.x = -triUV.x.x;
    if (normal.y < 0.0) triUV.y.x = -triUV.y.x;
    if (normal.z >= 0.0) triUV.z.x = -triUV.z.x;
    return triUV;
}
vec4 textureTriplanar(in sampler2D tex, in vec3 position, in vec3 normal) {
    TriplanarUV triUV = getTriplanarUV(position, normal);
    vec4 texX = texture2D(tex, triUV.x);
    vec4 texY = texture2D(tex, triUV.y);
    vec4 texZ = texture2D(tex, triUV.z);
    vec3 triW = getTriplanarWeights(position, normal);
    return texX * triW.x + texY * triW.y + texZ * triW.z;
}
void triPlanarWorldOrLocal() {
#ifndef USE_TRANSMISSION
    _triplanarPosition = fixToObject ? vTriLocalPosition : vTriWorldPosition;
#else
    _triplanarPosition = vWorldPosition;
#endif
    _triplanarNormal = normalize(fixToObject ? vTriLocalNormal : vTriWorldNormal);
}
`, 'append')

        shader.fragmentShader = replaceOrPrepend(shader.fragmentShader, 'vec4 diffuseColor = vec4( diffuse, opacity );', 'triPlanarWorldOrLocal();', 'append')
        shader.fragmentShader = shader.fragmentShader
            .replace('vec4 sampledDiffuseColor = texture2D( map, vMapUv );', 'vec4 sampledDiffuseColor = textureTriplanar( map, _triplanarPosition, _triplanarNormal );')
            .replace('vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );', 'vec4 texelRoughness = textureTriplanar( roughnessMap, _triplanarPosition, _triplanarNormal );')
            .replace('vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );', 'vec4 texelMetalness = textureTriplanar( metalnessMap, _triplanarPosition, _triplanarNormal );')
    }

    get extraUniforms() {
        return this.uniforms
    }
}

export const FRAGMENT_CLIP_MODE = {
    Circle: 0,
    Ellipse: 1,
    Rectangle: 2,
    Plane: 3,
    Sphere: 4,
}

/**
 * Analytical Circle/Ellipse/Rectangle/Plane/Sphere fragment section clipper.
 */
export class AurumFragmentClippingExtension {
    constructor(opts = {}) {
        this.enabled = opts.enabled ?? true
        this.mode = opts.mode ?? FRAGMENT_CLIP_MODE.Circle
        this.invert = Boolean(opts.invert)
        this.uniforms = {
            fragClippingPosition: { value: new Vector4(...(opts.position ?? [0.5, 0.5, 0, 0])) },
            fragClippingParams: { value: new Vector4(...(opts.params ?? [0.4, 0.4, 0, 0])) },
            fragClippingCamAspect: { value: opts.aspect ?? 1.0 },
        }
    }

    enableOnMaterial(material, { position, params, mode = FRAGMENT_CLIP_MODE.Circle, invert = false } = {}) {
        if (!material?.userData) return false
        material.userData._aurumFragClip = {
            clipEnabled: true,
            clipPosition: position ? new Vector4(...position) : new Vector4(0.5, 0.5, 0, 0),
            clipParams: params ? new Vector4(...params) : new Vector4(0.4, 0.4, 0, 0),
            clipMode: mode,
            clipInvert: Boolean(invert),
        }
        registerAurumMaterialExtensions(material, [this])
        return true
    }

    computeCacheKey(mat) {
        const c = mat?.userData?._aurumFragClip
        return `fclip:${this.enabled ? 1 : 0}:${c?.clipEnabled ? 1 : 0}:${c?.clipMode ?? 0}:${c?.clipInvert ? 1 : 0}`
    }

    parsFragmentSnippet(shader, mat) {
        const c = mat?.userData?._aurumFragClip
        if (!this.enabled || !c?.clipEnabled) return ''
        this.uniforms.fragClippingPosition.value.copy(c.clipPosition)
        this.uniforms.fragClippingParams.value.copy(c.clipParams)
        return `${GLSL_CAMERA_HELPERS}
uniform vec4 fragClippingPosition;
uniform vec4 fragClippingParams;
uniform float fragClippingCamAspect;
float evalFragClipping() {
    float mode = ${c.clipMode}.0;
    vec2 sc = viewToScreen(vViewPosition.xyz).xy;
    if (mode < 0.5) {
        vec2 p = sc; vec2 ct = fragClippingPosition.xy;
        p.y /= fragClippingCamAspect; ct.y /= fragClippingCamAspect;
        return length(p - ct) - fragClippingParams.x;
    } else if (mode < 1.5) {
        vec2 d = (sc - fragClippingPosition.xy) / max(fragClippingParams.xy, vec2(1e-4));
        return dot(d, d) - 1.0;
    } else if (mode < 2.5) {
        vec2 d = abs(sc - fragClippingPosition.xy) - fragClippingParams.xy * 0.5;
        return max(d.x, d.y);
    } else if (mode < 3.5) {
        return dot(-vViewPosition, normalize(fragClippingParams.xyz)) - fragClippingPosition.w;
    }
    return length(-vViewPosition - fragClippingPosition.xyz) - fragClippingParams.x;
}
`
    }

    shaderExtender(shader, mat) {
        const c = mat?.userData?._aurumFragClip
        if (!this.enabled || !c?.clipEnabled) return
        const cmp = c.clipInvert ? 'evalFragClipping() < 0.0' : 'evalFragClipping() > 0.0'
        shader.fragmentShader = replaceOrPrepend(shader.fragmentShader, '#include <clipping_planes_fragment>', `if (${cmp}) discard;`, 'append')
    }

    get extraUniforms() {
        return this.uniforms
    }
}

/**
 * Steep Relief Parallax Occlusion Mapping (linear march + binary search refinement + Sobel normals).
 */
export class AurumParallaxMappingExtension {
    constructor(opts = {}) {
        this.enabled = opts.enabled ?? true
        this.stepCount = opts.stepCount ?? 12
        this.binarySteps = opts.binarySteps ?? 5
    }

    enableOnMaterial(material) {
        if (!material?.userData) return false
        material.userData._aurumParallaxPom = true
        registerAurumMaterialExtensions(material, [this])
        return true
    }

    computeCacheKey(mat) {
        return `pom:${this.enabled ? 1 : 0}:${mat?.userData?._aurumParallaxPom ? 1 : 0}:${this.stepCount}:${this.binarySteps}`
    }

    parsFragmentSnippet(shader, mat) {
        if (!this.enabled || !mat?.userData?._aurumParallaxPom || !mat?.bumpMap) return ''
        return `
#define AURUM_POM_STEPS ${Math.max(1, Math.min(32, Math.round(this.stepCount)))}
#define AURUM_POM_B_STEPS ${Math.max(1, Math.min(8, Math.round(this.binarySteps)))}
float pomHeight(vec2 uv) { return texture2D(bumpMap, uv).r; }
vec3 pomCalcNormal(vec2 texCoords) {
    vec2 texOffs = 1.0 / max(vec2(textureSize(bumpMap, 0)), vec2(1.0));
    float h_xa = pomHeight(texCoords + texOffs * vec2(-1.0, 0.0));
    float h_xb = pomHeight(texCoords + texOffs * vec2(1.0, 0.0));
    float h_ya = pomHeight(texCoords + texOffs * vec2(0.0, -1.0));
    float h_yb = pomHeight(texCoords + texOffs * vec2(0.0, 1.0));
    return normalize(vec3((h_xa - h_xb) / texOffs.x, (h_ya - h_yb) / texOffs.y, 1.0));
}
vec3 reliefParallax(float frontFace, vec3 texDir3D, vec2 texCoord) {
    float surfSign = frontFace;
    float backFace = step(0.0, -surfSign);
    vec2 texStep = surfSign * texDir3D.xy / max(abs(texDir3D.z), 1e-4);
    vec2 texC = texCoord + surfSign * texStep + backFace * texStep;
    float mapH = 1.0;
    float stepH = 1.0 / float(AURUM_POM_STEPS);
    float bestH = mapH + stepH;
    for (int i = 0; i < AURUM_POM_STEPS; i++) {
        float stepActive = step(mapH, bestH - 1e-6);
        float nextH = bestH - stepH * stepActive;
        float sampledH = backFace + surfSign * pomHeight(texC - nextH * texStep);
        bestH = mix(bestH, nextH, stepActive);
        mapH = mix(mapH, sampledH, stepActive);
    }
    bestH += stepH;
    for (int i = 0; i < AURUM_POM_B_STEPS; i++) {
        stepH *= 0.5;
        bestH -= stepH;
        mapH = backFace + surfSign * pomHeight(texC - bestH * texStep);
        bestH += (bestH < mapH) ? stepH : 0.0;
    }
    bestH -= stepH * clamp((bestH - mapH) / max(stepH, 1e-5), 0.0, 1.0);
    return vec3(texC - bestH * texStep, bestH);
}
vec3 aurumPerturbPOM(inout vec3 norm) {
    if (abs(bumpScale) < 0.001) return vec3(vBumpMapUv, 0.0);
    float faceSign = sign(dot(norm, vViewPosition));
    vec3 N = normalize(norm);
    vec3 dp1 = dFdx(-vViewPosition);
    vec3 dp2 = dFdy(-vViewPosition);
    vec2 duv1 = dFdx(vBumpMapUv);
    vec2 duv2 = dFdy(vBumpMapUv);
    vec3 T = cross(dp2, N) * duv1.x + cross(N, dp1) * duv2.x;
    vec3 B = cross(dp2, N) * duv1.y + cross(N, dp1) * duv2.y;
    float invMax = inversesqrt(max(dot(T, T), dot(B, B)));
    mat3 tbn = mat3(T * invMax, B * invMax, N * bumpScale);
    vec3 tanDir = normalize(inverse(tbn) * (-vViewPosition));
    vec3 pUv = reliefParallax(faceSign, tanDir, vBumpMapUv);
    tbn[2] = faceSign * N / bumpScale;
    norm = normalize(tbn * pomCalcNormal(pUv.xy));
    return pUv;
}
`
    }

    shaderExtender(shader, mat) {
        if (!this.enabled || !mat?.userData?._aurumParallaxPom || !mat?.bumpMap) return
        shader.fragmentShader = replaceOrPrepend(shader.fragmentShader, '#include <normal_fragment_maps>', 'aurumPerturbPOM(normal);', 'append')
    }
}

// ---------------------------------------------------------------------------
// 2. Temporal AA, Progressive Jitter, Velocity Buffer, Frame Fade, SSBevel,
//    Bokeh DoF, SSGI, SSContactShadows, HDRi Ground Dome & Filmic Post Passes
// ---------------------------------------------------------------------------

/**
 * 17-sample Halton/quasi-Monte-Carlo sub-pixel jitter sequence from progressive anti-aliasing.
 */
export const SUBPIXEL_JITTER_17 = [
    { x: 0, y: 0 },
    { x: -0.5, y: 0 },
    { x: -0.375, y: -0.25 },
    { x: -0.1875, y: -0.125 },
    { x: -0.125, y: -0.375 },
    { x: 0.0625, y: -0.0625 },
    { x: 0.125, y: -0.3125 },
    { x: 0.375, y: -0.4375 },
    { x: 0.3125, y: -0.1875 },
    { x: 0.25, y: 0.0625 },
    { x: 0.4375, y: 0.25 },
    { x: 0.1875, y: 0.3125 },
    { x: 0, y: 0.4375 },
    { x: -0.0625, y: 0.1875 },
    { x: -0.25, y: 0.375 },
    { x: -0.4375, y: 0.5 },
    { x: -0.3125, y: 0.125 },
]

function createFullscreenBlitQuad(material) {
    const scene = new Scene()
    const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
    const mesh = new Mesh(new PlaneGeometry(2, 2), material)
    mesh.frustumCulled = false
    scene.add(mesh)
    return { scene, camera, mesh }
}

/**
 * Progressive multi-frame sub-pixel jitter + linear moving average accumulator.
 */
export class AurumProgressiveAccumulator {
    constructor(width = 1280, height = 720, maxFrames = 34) {
        this.maxFrameCount = maxFrames
        this.jitterEnabled = true
        this.lastFrameRT = new WebGLRenderTarget(width, height, {
            minFilter: LinearFilter,
            magFilter: LinearFilter,
            type: HalfFloatType,
            depthBuffer: false,
        })
        this.accumRT = new WebGLRenderTarget(width, height, {
            minFilter: LinearFilter,
            magFilter: LinearFilter,
            type: HalfFloatType,
            depthBuffer: false,
        })
        this.blendMaterial = new ShaderMaterial({
            uniforms: {
                tDiffuse: { value: null },
                tDiffuse2: { value: this.lastFrameRT.texture },
                weight: { value: new Vector4(1, 1, 1, 1) },
                weight2: { value: new Vector4(0, 0, 0, 0) },
            },
            vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
            fragmentShader: `
uniform vec4 weight;
uniform vec4 weight2;
uniform sampler2D tDiffuse;
uniform sampler2D tDiffuse2;
varying vec2 vUv;
void main() {
    vec4 texel = clamp(weight * texture2D(tDiffuse, vUv) + weight2 * texture2D(tDiffuse2, vUv), vec4(0.0), vec4(120.0));
    gl_FragColor = texel;
}
`,
            depthWrite: false,
            depthTest: false,
        })
        this._quad = createFullscreenBlitQuad(this.blendMaterial)
    }

    applySubpixelJitter(camera, frameCount, width, height) {
        if (!this.jitterEnabled || frameCount < 1 || !camera?.setViewOffset) return false
        const j = SUBPIXEL_JITTER_17[frameCount % SUBPIXEL_JITTER_17.length]
        camera.setViewOffset(width, height, j.x, j.y, width, height)
        return true
    }

    clearJitter(camera) {
        camera?.clearViewOffset?.()
    }

    accumulate(renderer, currentTexture, frameCount, writeToTarget = null) {
        const w = 1 / (Math.max(frameCount, 0) + 1)
        this.blendMaterial.uniforms.tDiffuse.value = currentTexture
        this.blendMaterial.uniforms.tDiffuse2.value = this.lastFrameRT.texture
        this.blendMaterial.uniforms.weight.value.setScalar(w)
        this.blendMaterial.uniforms.weight2.value.setScalar(1 - w)

        const prevTarget = renderer.getRenderTarget()
        renderer.setRenderTarget(this.accumRT)
        renderer.render(this._quad.scene, this._quad.camera)
        // Swap accumRT <-> lastFrameRT cleanly without GPU readback
        const tmp = this.lastFrameRT
        this.lastFrameRT = this.accumRT
        this.accumRT = tmp
        if (writeToTarget !== undefined) {
            renderer.setRenderTarget(writeToTarget)
        } else {
            renderer.setRenderTarget(prevTarget)
        }
        return this.lastFrameRT.texture
    }

    setSize(w, h) {
        this.lastFrameRT.setSize(w, h)
        this.accumRT.setSize(w, h)
    }

    dispose() {
        this.lastFrameRT.dispose()
        this.accumRT.dispose()
        this.blendMaterial.dispose()
        this._quad.mesh.geometry.dispose()
    }
}

/**
 * Per-object motion velocity buffer override material + Screen-Space TAA Reprojection Shader.
 */
export function createVelocityOverrideMaterial() {
    const prevWorldMap = new WeakMap()
    const mat = new ShaderMaterial({
        uniforms: {
            currentProjectionViewMatrix: { value: new Matrix4() },
            lastProjectionViewMatrix: { value: new Matrix4() },
            modelMatrixPrevious: { value: new Matrix4() },
        },
        vertexShader: `
varying vec3 vWorldPosition;
varying vec3 vWorldPositionPrevious;
uniform mat4 modelMatrixPrevious;
void main() {
    vec4 mvPos = vec4(position, 1.0);
    vWorldPosition = (modelMatrix * mvPos).xyz;
    vWorldPositionPrevious = (modelMatrixPrevious * mvPos).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * mvPos;
}
`,
        fragmentShader: `
varying vec3 vWorldPosition;
varying vec3 vWorldPositionPrevious;
uniform mat4 currentProjectionViewMatrix;
uniform mat4 lastProjectionViewMatrix;
void main() {
    vec4 currClip = currentProjectionViewMatrix * vec4(vWorldPosition, 1.0);
    vec4 prevClip = lastProjectionViewMatrix * vec4(vWorldPositionPrevious, 1.0);
    vec2 currNDC = currClip.xy / currClip.w;
    vec2 prevNDC = prevClip.xy / prevClip.w;
    vec2 vel = (abs(prevNDC.x) >= 1.0 || abs(prevNDC.y) >= 1.0) ? vec2(0.0) : 0.5 * (currNDC - prevNDC);
    vel = clamp(vel, -1.0, 1.0);
    vel = sign(vel) * pow(abs(vel), vec2(0.25));
    gl_FragColor = vec4(vel * 0.5 + 0.5, 1.0, 1.0);
}
`,
    })
    mat.onBeforeRender = (_r, _s, _c, _g, object) => {
        const prev = prevWorldMap.get(object)
        mat.uniforms.modelMatrixPrevious.value.copy(prev || object.matrixWorld)
        if (prev) prev.copy(object.matrixWorld)
        else prevWorldMap.set(object, object.matrixWorld.clone())
    }
    return mat
}

/**
 * Temporal Anti-Aliasing pass with 3x3 closest-depth velocity dilation, AABB variance clipping,
 * luminance-unbiased exponential feedback, and velocity buffer fallback.
 */
export class AurumTemporalAAPass {
    constructor(width = 1280, height = 720) {
        this.enabled = true
        this.feedBack = new Vector2(0.88, 0.97)
        this.material = new ShaderMaterial({
            defines: { HAS_VELOCITY_BUFFER: 0, QUALITY: 1, BACKGROUND_TAA: 0 },
            uniforms: {
                currentRT: { value: null },
                previousRT: { value: null },
                previousRTSize: { value: new Vector2(width, height) },
                cameraNearFar: { value: new Vector2(0.08, 180) },
                lastProjectionViewMatrix: { value: new Matrix4() },
                currentProjectionViewMatrix: { value: new Matrix4() },
                projection: { value: new Matrix4() },
                inverseViewMatrix: { value: new Matrix4() },
                feedBack: { value: this.feedBack },
                firstFrame: { value: true },
                tNormalDepth: { value: null },
                tVelocity: { value: null },
            },
            vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
            fragmentShader: `
${GLSL_DEPTH_UNPACK_HELPERS}
varying vec2 vUv;
uniform sampler2D currentRT;
uniform sampler2D previousRT;
uniform vec2 previousRTSize;
uniform mat4 lastProjectionViewMatrix;
uniform mat4 currentProjectionViewMatrix;
uniform mat4 inverseViewMatrix;
uniform vec2 feedBack;
uniform bool firstFrame;
#if HAS_VELOCITY_BUFFER == 1
uniform sampler2D tVelocity;
#endif
vec3 findClosest3x3(vec2 uv) {
    vec3 offset = vec3(-1.0, 1.0, 0.0);
    vec2 ts = 1.0 / max(previousRTSize, vec2(1.0));
    vec3 dmin = vec3(-1.0, 1.0, getDepth(uv + offset.xy * ts));
    vec3 candidates[8];
    candidates[0] = vec3(0.0, 1.0, getDepth(uv + offset.zy * ts));
    candidates[1] = vec3(1.0, 1.0, getDepth(uv + offset.yy * ts));
    candidates[2] = vec3(-1.0, 0.0, getDepth(uv + offset.xz * ts));
    candidates[3] = vec3(0.0, 0.0, getDepth(uv));
    candidates[4] = vec3(1.0, 0.0, getDepth(uv + offset.yz * ts));
    candidates[5] = vec3(-1.0, -1.0, getDepth(uv + offset.xx * ts));
    candidates[6] = vec3(0.0, -1.0, getDepth(uv + offset.zx * ts));
    candidates[7] = vec3(1.0, -1.0, getDepth(uv + offset.yx * ts));
    for (int i = 0; i < 8; i++) {
        if (dmin.z > candidates[i].z) dmin = candidates[i];
    }
    return vec3(uv + ts * dmin.xy, dmin.z);
}
vec4 clipAABB(vec4 aMin, vec4 aMax, vec4 p) {
    vec4 pClip = 0.5 * (aMax + aMin);
    vec4 eClip = 0.5 * (aMax - aMin) + 1e-8;
    vec4 vClip = p - pClip;
    vec4 vUnit = abs(vClip / eClip);
    float maUnit = max(vUnit.x, max(vUnit.y, vUnit.z));
    return maUnit > 1.0 ? pClip + vClip / maUnit : p;
}
vec2 computeSSVelocity(vec3 worldPos) {
    vec4 currClip = currentProjectionViewMatrix * vec4(worldPos, 1.0);
    vec4 prevClip = lastProjectionViewMatrix * vec4(worldPos, 1.0);
    vec2 currNDC = currClip.xy / currClip.w;
    vec2 prevNDC = prevClip.xy / prevClip.w;
    if (abs(prevNDC.x) >= 1.0 || abs(prevNDC.y) >= 1.0) return vec2(0.0);
    return 0.5 * (currNDC - prevNDC);
}
vec4 computeTAA(vec2 uv, vec2 vel, float fbScale) {
    vec4 cur = texture2D(currentRT, uv);
    vec4 prev = texture2D(previousRT, uv - vel);
    vec3 offset = vec3(1.0, -1.0, 0.0);
    vec2 ts = 1.0 / max(previousRTSize, vec2(1.0));
    vec4 tl = texture2D(currentRT, uv + offset.yx * ts);
    vec4 tc = texture2D(currentRT, uv + offset.zx * ts);
    vec4 tr = texture2D(currentRT, uv + offset.xx * ts);
    vec4 ml = texture2D(currentRT, uv + offset.yz * ts);
    vec4 mr = texture2D(currentRT, uv + offset.xz * ts);
    vec4 bl = texture2D(currentRT, uv + offset.yy * ts);
    vec4 bc = texture2D(currentRT, uv + offset.zy * ts);
    vec4 br = texture2D(currentRT, uv + offset.xy * ts);
    vec4 mc = cur;
    vec4 corners = 2.0 * (tr + bl + br + tl) - 2.0 * mc;
    mc = max(vec4(0.0), mc + (mc - corners * 0.166667) * 2.718282 * 0.3);
    vec4 min5 = min(tc, min(ml, min(mc, min(mr, bc))));
    vec4 max5 = max(tc, max(ml, max(mc, max(mr, bc))));
    vec4 cmin = 0.5 * (min(min5, min(tl, min(tr, min(bl, br)))) + min5);
    vec4 cmax = 0.5 * (max(max5, max(tl, max(tr, max(bl, br)))) + max5);
    prev = clipAABB(cmin, cmax, prev);
    float lum0 = dot(cur.rgb, vec3(0.2126, 0.7152, 0.0722));
    float lum1 = dot(prev.rgb, vec3(0.2126, 0.7152, 0.0722));
    float diff = abs(lum0 - lum1) / max(lum0, max(lum1, 0.2));
    float w = 1.0 - diff;
    float kFb = mix(feedBack.x, feedBack.y, w * w);
    return mix(cur, prev, clamp(kFb * fbScale, 0.0, 1.0));
}
void main() {
    vec3 cFrag = findClosest3x3(vUv);
    if (firstFrame || cFrag.z > 0.999) {
        gl_FragColor = texture2D(currentRT, vUv);
        return;
    }
#if HAS_VELOCITY_BUFFER == 1
    vec2 vel = texture2D(tVelocity, cFrag.xy).xy * 2.0 - 1.0;
    vel = sign(vel) * pow(abs(vel), vec2(4.0));
#else
    float viewZ = mix(-cameraNearFar.x, -cameraNearFar.y, cFrag.z);
    vec3 worldPos = (inverseViewMatrix * vec4(screenToView(cFrag.xy, viewZ), 1.0)).xyz;
    vec2 vel = computeSSVelocity(worldPos);
#endif
    gl_FragColor = computeTAA(vUv, vel, 1.0);
}
`,
            depthWrite: false,
            depthTest: false,
        })
        this._quad = createFullscreenBlitQuad(this.material)
    }

    render(renderer, currentTex, previousTex, normalDepthTex, camera, writeTarget = null) {
        if (!this.enabled) return
        const u = this.material.uniforms
        u.currentRT.value = currentTex
        u.previousRT.value = previousTex
        u.tNormalDepth.value = normalDepthTex
        if (camera) {
            u.projection.value.copy(camera.projectionMatrix)
            u.inverseViewMatrix.value.copy(camera.matrixWorld)
            u.currentProjectionViewMatrix.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
            u.cameraNearFar.value.set(camera.near || 0.08, camera.far || 180)
        }
        renderer.setRenderTarget(writeTarget)
        renderer.render(this._quad.scene, this._quad.camera)
        u.lastProjectionViewMatrix.value.copy(u.currentProjectionViewMatrix.value)
        u.firstFrame.value = false
    }

    resetHistory() {
        this.material.uniforms.firstFrame.value = true
    }

    setSize(w, h) {
        this.material.uniforms.previousRTSize.value.set(w, h)
        this.resetHistory()
    }

    dispose() {
        this.material.dispose()
        this._quad.mesh.geometry.dispose()
    }
}

/**
 * 3-stage Screen-Space Bevel pass (edge discontinuity detector -> separable Gaussian blur -> 5x5 rotated normal smoother)
 * + material extension hook for rounding razor-sharp CAD prong & bezel highlights.
 */
export class AurumSSBevelPass {
    constructor(width = 1280, height = 720) {
        this.enabled = true
        this.sceneBevelRadius = 2.0
        this.edgeTarget = new WebGLRenderTarget(width, height, { minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false })
        this.blurTempTarget = new WebGLRenderTarget(Math.max(1, width >> 1), Math.max(1, height >> 1), { minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false })
        this.bevelNormalTarget = new WebGLRenderTarget(width, height, { minFilter: NearestFilter, magFilter: NearestFilter, type: HalfFloatType, depthBuffer: false })

        this.edgeMaterial = new ShaderMaterial({
            uniforms: {
                tNormalDepth: { value: null },
                tNormalBuffer: { value: null },
                screenSize: { value: new Vector2(width, height) },
                radius: { value: 10 },
                cameraNearFar: { value: new Vector2(0.08, 180) },
                projection: { value: new Matrix4() },
            },
            vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
            fragmentShader: `
${GLSL_DEPTH_UNPACK_HELPERS}
uniform sampler2D tNormalBuffer;
uniform vec2 screenSize;
uniform float radius;
void main() {
    vec2 uv = gl_FragCoord.xy / screenSize;
    float d0 = getDepth(uv);
    if (d0 > 0.999) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
    vec3 n1 = 2.0 * texture2D(tNormalBuffer, uv + vec2(0.0, radius) / screenSize).rgb - 1.0;
    vec3 n2 = 2.0 * texture2D(tNormalBuffer, uv - vec2(0.0, radius) / screenSize).rgb - 1.0;
    vec3 n3 = 2.0 * texture2D(tNormalBuffer, uv + vec2(radius, 0.0) / screenSize).rgb - 1.0;
    vec3 n4 = 2.0 * texture2D(tNormalBuffer, uv - vec2(radius, 0.0) / screenSize).rgb - 1.0;
    float d1 = depthToViewZ(getDepth(uv + vec2(0.0, radius) / screenSize));
    float d2 = depthToViewZ(getDepth(uv - vec2(0.0, radius) / screenSize));
    float d3 = depthToViewZ(getDepth(uv + vec2(radius, 0.0) / screenSize));
    float d4 = depthToViewZ(getDepth(uv - vec2(radius, 0.0) / screenSize));
    float normalW = 1.0 - step(0.9, min(abs(dot(n1, n2)), abs(dot(n3, n4))));
    float depthW = step(max(abs(d1 - d2), abs(d3 - d4)), 0.2);
    gl_FragColor = vec4(vec3(normalW * depthW), 1.0);
}
`,
            depthWrite: false,
            depthTest: false,
        })

        this.smoothMaterial = new ShaderMaterial({
            uniforms: {
                tNormalDepth: { value: null },
                tNormalBuffer: { value: null },
                edgeMaskBuffer: { value: this.edgeTarget.texture },
                screenSize: { value: new Vector2(width, height) },
                radius: { value: this.sceneBevelRadius },
                dpr: { value: 1.0 },
                frameCount: { value: 0 },
                cameraPositionWorld: { value: new Vector3(0, 0, 5) },
                cameraNearFar: { value: new Vector2(0.08, 180) },
                projection: { value: new Matrix4() },
            },
            vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
            fragmentShader: `
${GLSL_NOISE_HELPERS}${GLSL_DEPTH_UNPACK_HELPERS}
uniform sampler2D tNormalBuffer;
uniform sampler2D edgeMaskBuffer;
uniform vec2 screenSize;
uniform float radius;
uniform float dpr;
uniform float frameCount;
uniform vec3 cameraPositionWorld;
const float DEPTH_STEP = 0.02;
void main() {
    vec2 uv = gl_FragCoord.xy / screenSize;
    vec4 edgeMask = texture2D(edgeMaskBuffer, uv);
    vec3 baseN = 2.0 * texture2D(tNormalBuffer, uv).rgb - 1.0;
    if (edgeMask.x <= 0.0) {
        gl_FragColor = vec4(0.5 * baseN + 0.5, 1.0);
        return;
    }
    float depth = getDepth(uv);
    vec2 invSize = 1.0 / max(screenSize, vec2(1.0));
    float theta = 6.283185 * random(frameCount * 0.1);
    float s = sin(theta), c = cos(theta);
    mat2 rotM = mat2(c, s, -s, c);
    float d2 = dot(cameraPositionWorld, cameraPositionWorld);
    float radMod = clamp(1.0 / (1.0 + pow(abs(d2), 0.5)), 0.0, 1.0);
    float effRad = radius * 2.0 * dpr * radMod;
    vec3 avgN = baseN;
    for (int ix = 0; ix < 5; ix++) {
        for (int iy = 0; iy < 5; iy++) {
            vec2 off = rotM * vec2(float(ix) - 2.0, float(iy) - 2.0) * effRad * invSize;
            float offD = getDepth(uv + off);
            float w = 1.0 - step(DEPTH_STEP, abs(offD - depth));
            vec3 offN = 2.0 * texture2D(tNormalBuffer, uv + off).rgb - 1.0;
            if (dot(offN, offN) > 0.0) avgN += offN * w;
        }
    }
    vec3 outN = normalize(avgN);
    gl_FragColor = vec4(0.5 * outN + 0.5, 1.0);
}
`,
            depthWrite: false,
            depthTest: false,
        })

        this._quadEdge = createFullscreenBlitQuad(this.edgeMaterial)
        this._quadSmooth = createFullscreenBlitQuad(this.smoothMaterial)
    }

    render(renderer, normalDepthTex, normalBufferTex, camera, frameCount = 0) {
        if (!this.enabled) return normalBufferTex
        this.edgeMaterial.uniforms.tNormalDepth.value = normalDepthTex
        this.edgeMaterial.uniforms.tNormalBuffer.value = normalBufferTex
        this.smoothMaterial.uniforms.tNormalDepth.value = normalDepthTex
        this.smoothMaterial.uniforms.tNormalBuffer.value = normalBufferTex
        this.smoothMaterial.uniforms.radius.value = this.sceneBevelRadius
        this.smoothMaterial.uniforms.frameCount.value = frameCount
        if (camera) {
            this.edgeMaterial.uniforms.projection.value.copy(camera.projectionMatrix)
            this.edgeMaterial.uniforms.cameraNearFar.value.set(camera.near || 0.08, camera.far || 180)
            this.smoothMaterial.uniforms.projection.value.copy(camera.projectionMatrix)
            this.smoothMaterial.uniforms.cameraNearFar.value.set(camera.near || 0.08, camera.far || 180)
            camera.getWorldPosition(this.smoothMaterial.uniforms.cameraPositionWorld.value)
        }
        const prev = renderer.getRenderTarget()
        renderer.setRenderTarget(this.edgeTarget)
        renderer.render(this._quadEdge.scene, this._quadEdge.camera)
        renderer.setRenderTarget(this.bevelNormalTarget)
        renderer.render(this._quadSmooth.scene, this._quadSmooth.camera)
        renderer.setRenderTarget(prev)
        return this.bevelNormalTarget.texture
    }

    createMaterialExtension() {
        const pass = this
        return {
            extraUniforms: { tSSBevelMap: { value: pass.bevelNormalTarget.texture } },
            isCompatible: (mat) => Boolean(mat?.isMeshStandardMaterial || mat?.isMeshPhysicalMaterial),
            computeCacheKey: (mat) => `ssb:${pass.enabled ? 1 : 0}:${mat?.userData?._hasSSBevel ? 1 : 0}`,
            parsFragmentSnippet: (_s, mat) => (pass.enabled && mat?.userData?._hasSSBevel ? `${GLSL_CAMERA_HELPERS}\nuniform sampler2D tSSBevelMap;\n` : ''),
            shaderExtender: (shader, mat) => {
                if (!pass.enabled || !mat?.userData?._hasSSBevel) return
                pass.bevelNormalTarget.texture && (shader.uniforms.tSSBevelMap.value = pass.bevelNormalTarget.texture)
                shader.fragmentShader = replaceOrPrepend(
                    shader.fragmentShader,
                    '#include <normal_fragment_maps>',
                    'normal = normalize(2.0 * texture2D(tSSBevelMap, viewToScreen(vViewPosition.xyz).xy).rgb - 1.0);',
                    'append'
                )
            },
        }
    }

    setSize(w, h) {
        this.edgeTarget.setSize(w, h)
        this.blurTempTarget.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1))
        this.bevelNormalTarget.setSize(w, h)
        this.edgeMaterial.uniforms.screenSize.value.set(w, h)
        this.smoothMaterial.uniforms.screenSize.value.set(w, h)
    }

    dispose() {
        this.edgeTarget.dispose()
        this.blurTempTarget.dispose()
        this.bevelNormalTarget.dispose()
        this.edgeMaterial.dispose()
        this.smoothMaterial.dispose()
        this._quadEdge.mesh.geometry.dispose()
        this._quadSmooth.mesh.geometry.dispose()
    }
}

/**
 * 3-pass Depth of Field (computeCoC -> separable expandNear background dilation -> circular bokeh gather).
 */
export class AurumDepthOfFieldPass {
    constructor(width = 1280, height = 720) {
        this.enabled = false
        this.nearFarBlurScale = new Vector2(0.25, 0.25)
        this.focalDepthRange = new Vector2(4.4, 1.5)
        const w2 = Math.max(1, width >> 1), h2 = Math.max(1, height >> 1)
        this.cocTarget = new WebGLRenderTarget(w2, h2, { minFilter: LinearFilter, magFilter: LinearFilter, type: HalfFloatType, depthBuffer: false })
        this.expandTarget = new WebGLRenderTarget(w2, h2, { minFilter: LinearFilter, magFilter: LinearFilter, type: HalfFloatType, depthBuffer: false })

        this.computeCocMaterial = new ShaderMaterial({
            uniforms: {
                colorTexture: { value: null },
                tNormalDepth: { value: null },
                cameraNearFar: { value: new Vector2(0.08, 180) },
                nearFarBlurScale: { value: this.nearFarBlurScale },
                focalDepthRange: { value: this.focalDepthRange },
                projection: { value: new Matrix4() },
            },
            vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
            fragmentShader: `
${GLSL_DEPTH_UNPACK_HELPERS}
varying vec2 vUv;
uniform sampler2D colorTexture;
uniform vec2 nearFarBlurScale;
uniform vec2 focalDepthRange;
void main() {
    float depth = getDepth(vUv);
    float coc = 0.0;
    if (depth >= 0.999) {
        coc = max(nearFarBlurScale.x, nearFarBlurScale.y);
    } else {
        float linD = mix(cameraNearFar.x, cameraNearFar.y, depth);
        coc = clamp((linD - focalDepthRange.x) / max(focalDepthRange.y, 1e-4), -1.0, 1.0);
        coc = coc > 0.0 ? coc * nearFarBlurScale.y : coc * nearFarBlurScale.x;
    }
    gl_FragColor = vec4(texture2D(colorTexture, vUv).rgb, 0.5 * coc + 0.5);
}
`,
            depthWrite: false,
            depthTest: false,
        })

        this.expandCocMaterial = new ShaderMaterial({
            uniforms: {
                colorTexture: { value: null },
                tNormalDepth: { value: null },
                colorTextureSize: { value: new Vector2(w2, h2) },
                direction: { value: new Vector2(1, 0) },
                cameraNearFar: { value: new Vector2(0.08, 180) },
                projection: { value: new Matrix4() },
            },
            vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
            fragmentShader: `
${GLSL_DEPTH_UNPACK_HELPERS}
varying vec2 vUv;
uniform sampler2D colorTexture;
uniform vec2 colorTextureSize;
uniform vec2 direction;
void main() {
    vec2 offset = 2.0 * direction / max(colorTextureSize, vec2(1.0));
    bool isBg = getDepth(vUv) > 0.999;
    vec2 sOff = 0.8 * offset;
    float c0 = 2.0 * texture2D(colorTexture, vUv).a - 1.0;
    float c1 = 2.0 * texture2D(colorTexture, vUv - 5.0 * sOff).a - 1.0;
    float c2 = 2.0 * texture2D(colorTexture, vUv - 4.0 * sOff).a - 1.0;
    float c3 = 2.0 * texture2D(colorTexture, vUv - 3.0 * sOff).a - 1.0;
    float c4 = 2.0 * texture2D(colorTexture, vUv - 2.0 * sOff).a - 1.0;
    float c5 = 2.0 * texture2D(colorTexture, vUv - 1.0 * sOff).a - 1.0;
    float c6 = 2.0 * texture2D(colorTexture, vUv + 1.0 * sOff).a - 1.0;
    float c7 = 2.0 * texture2D(colorTexture, vUv + 2.0 * sOff).a - 1.0;
    float c8 = 2.0 * texture2D(colorTexture, vUv + 3.0 * sOff).a - 1.0;
    float c9 = 2.0 * texture2D(colorTexture, vUv + 4.0 * sOff).a - 1.0;
    float c10 = 2.0 * texture2D(colorTexture, vUv + 5.0 * sOff).a - 1.0;
    float coc = 0.0;
    if (isBg) {
        coc = abs(c0)*0.095474 + (abs(c1)+abs(c10))*0.084264 + (abs(c2)+abs(c9))*0.088139 + (abs(c3)+abs(c8))*0.091276 + (abs(c4)+abs(c7))*0.093585 + (abs(c5)+abs(c6))*0.094998;
    } else {
        coc = min(c0, 0.0);
        coc = min(c1 * 0.3, coc); coc = min(c2 * 0.5, coc); coc = min(c3 * 0.75, coc); coc = min(c4 * 0.8, coc); coc = min(c5 * 0.95, coc);
        coc = min(c6 * 0.95, coc); coc = min(c7 * 0.8, coc); coc = min(c8 * 0.75, coc); coc = min(c9 * 0.5, coc); coc = min(c10 * 0.3, coc);
        if (abs(c0) > abs(coc)) coc = c0;
    }
    gl_FragColor = vec4(texture2D(colorTexture, vUv).rgb, 0.5 * coc + 0.5);
}
`,
            depthWrite: false,
            depthTest: false,
        })

        this.bokehMaterial = new ShaderMaterial({
            uniforms: {
                colorTexture: { value: null },
                cocTexture: { value: null },
                colorTextureSize: { value: new Vector2(w2, h2) },
            },
            vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
            fragmentShader: `
varying vec2 vUv;
uniform sampler2D colorTexture;
uniform sampler2D cocTexture;
uniform vec2 colorTextureSize;
void main() {
    float coc = abs(texture2D(cocTexture, vUv).a * 2.0 - 1.0);
    float blurDist = coc * 8.0;
    vec3 sum = vec3(0.0);
    float wSum = 0.0;
    for (int i = 0; i < 16; i++) {
        float ang = float(i) * 2.3999632; // Golden angle Poisson bokeh spiral
        float r = sqrt((float(i) + 0.5) / 16.0);
        vec2 off = vec2(cos(ang), sin(ang)) * r * blurDist / max(colorTextureSize, vec2(1.0));
        vec4 sCol = texture2D(colorTexture, vUv + off);
        float sCoc = abs(sCol.a * 2.0 - 1.0);
        float w = clamp(sCoc * sCoc * sCoc + 0.08, 0.08, 1.0);
        sum += sCol.rgb * w;
        wSum += w;
    }
    gl_FragColor = vec4(min(vec3(72.0), max(vec3(0.0), sum / max(wSum, 1e-4))), 1.0);
}
`,
            depthWrite: false,
            depthTest: false,
        })

        this._quadCoc = createFullscreenBlitQuad(this.computeCocMaterial)
        this._quadExp = createFullscreenBlitQuad(this.expandCocMaterial)
        this._quadBokeh = createFullscreenBlitQuad(this.bokehMaterial)
    }

    render(renderer, inputTex, normalDepthTex, camera, writeTarget = null) {
        if (!this.enabled) return inputTex
        this.computeCocMaterial.uniforms.colorTexture.value = inputTex
        this.computeCocMaterial.uniforms.tNormalDepth.value = normalDepthTex
        this.expandCocMaterial.uniforms.tNormalDepth.value = normalDepthTex
        if (camera) {
            this.computeCocMaterial.uniforms.cameraNearFar.value.set(camera.near || 0.08, camera.far || 180)
            this.expandCocMaterial.uniforms.cameraNearFar.value.set(camera.near || 0.08, camera.far || 180)
        }
        const prev = renderer.getRenderTarget()
        renderer.setRenderTarget(this.cocTarget)
        renderer.render(this._quadCoc.scene, this._quadCoc.camera)

        this.expandCocMaterial.uniforms.colorTexture.value = this.cocTarget.texture
        this.expandCocMaterial.uniforms.direction.value.set(1, 0)
        renderer.setRenderTarget(this.expandTarget)
        renderer.render(this._quadExp.scene, this._quadExp.camera)

        this.expandCocMaterial.uniforms.colorTexture.value = this.expandTarget.texture
        this.expandCocMaterial.uniforms.direction.value.set(0, 1)
        renderer.setRenderTarget(this.cocTarget)
        renderer.render(this._quadExp.scene, this._quadExp.camera)

        this.bokehMaterial.uniforms.colorTexture.value = this.cocTarget.texture
        this.bokehMaterial.uniforms.cocTexture.value = this.cocTarget.texture
        renderer.setRenderTarget(writeTarget)
        renderer.render(this._quadBokeh.scene, this._quadBokeh.camera)
        if (writeTarget === null) return null
        renderer.setRenderTarget(prev)
        return writeTarget.texture
    }

    setSize(w, h) {
        const w2 = Math.max(1, w >> 1), h2 = Math.max(1, h >> 1)
        this.cocTarget.setSize(w2, h2)
        this.expandTarget.setSize(w2, h2)
        this.expandCocMaterial.uniforms.colorTextureSize.value.set(w2, h2)
        this.bokehMaterial.uniforms.colorTextureSize.value.set(w2, h2)
    }

    dispose() {
        this.cocTarget.dispose()
        this.expandTarget.dispose()
        this.computeCocMaterial.dispose()
        this.expandCocMaterial.dispose()
        this.bokehMaterial.dispose()
        this._quadCoc.mesh.geometry.dispose()
        this._quadExp.mesh.geometry.dispose()
        this._quadBokeh.mesh.geometry.dispose()
    }
}

/**
 * Screen-Space Ray-Traced Global Illumination + RTAO accumulation pass.
 */
export class AurumSSGIPass {
    constructor(width = 1280, height = 720, enableGI = true) {
        this.enabled = true
        this.giEnabled = enableGI
        this.ssgiTarget = new WebGLRenderTarget(width, height, { minFilter: LinearFilter, magFilter: LinearFilter, type: HalfFloatType, depthBuffer: false })
        this.material = new ShaderMaterial({
            defines: { SSGI_ENABLED: enableGI ? 1 : 0, RTAO_STEP_COUNT: 4 },
            uniforms: {
                tNormalDepth: { value: null },
                tLastFrame: { value: null },
                tLastThis: { value: this.ssgiTarget.texture },
                frameCount2: { value: 1 },
                intensity: { value: 2.0 },
                objectRadius: { value: 2.0 },
                rayCount: { value: 2.0 },
                power: { value: 1.1 },
                bias: { value: 0.015 },
                falloff: { value: 0.7 },
                tolerance: { value: 1.5 },
                autoRadius: { value: true },
                projection: { value: new Matrix4() },
                cameraPositionWorld: { value: new Vector3() },
                cameraNearFar: { value: new Vector2(0.08, 180) },
            },
            vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
            fragmentShader: `
${GLSL_NOISE_HELPERS}${GLSL_CAMERA_HELPERS}${GLSL_DEPTH_UNPACK_HELPERS}${GLSL_SSRT_RAYMARCH}
varying vec2 vUv;
uniform sampler2D tLastFrame;
uniform sampler2D tLastThis;
uniform float frameCount2;
uniform float intensity;
uniform float objectRadius;
uniform float rayCount;
uniform float bias;
uniform float falloff;
uniform float tolerance;
uniform bool autoRadius;
vec4 calculateGI(float seed, vec3 screenPos, vec3 normal, float radiusFactor) {
    vec3 viewPos = screenToView(screenPos.xy, screenPos.z);
    vec2 E = vec2(random3(vec3(gl_FragCoord.xy, frameCount2 + seed)), random3(vec3(gl_FragCoord.yx, frameCount2 * 7.0 + seed)));
    vec3 L = vec3(E, interleavedGradientNoise(gl_FragCoord.xy, frameCount2 * 5.0)) * 2.0 - 1.0;
    L = normalize(L) * sign(dot(L, normal));
    float rayLen = (autoRadius ? length(viewPos - screenToView(screenPos.xy + objectRadius * 0.1, screenPos.z)) : objectRadius) * radiusFactor;
    rayLen = max(rayLen, 0.001);
    float r = interleavedGradientNoise(gl_FragCoord.xy, frameCount2 * 14.0 + seed) + 0.05;
    vec3 state = vec3(1.0, (r + 0.5) / float(RTAO_STEP_COUNT), 2.0);
    viewPos += normal * max(-0.01 * viewPos.z, 0.001);
    vec3 hitScreen = traceScreenRay(viewPos, L * rayLen, tolerance * rayLen, state, RTAO_STEP_COUNT);
    vec3 hitView = screenToView(hitScreen.xy, hitScreen.z);
    float dist = (state.z > 1.0 ? 999999.0 : length(hitView - viewPos)) * falloff;
    float ao = max(dot(normal, L) + viewPos.z * bias, 0.0) / (dist * dist + 0.01);
#if SSGI_ENABLED > 0
    vec3 hitCol = texture2D(tLastFrame, hitScreen.xy).rgb;
    vec3 hitN = getViewNormal(hitScreen.xy);
    float giW = clamp(1.0 / (dist + 0.01), 0.0, 1.0) * clamp(dot(normal, L), 0.0, 1.0) * clamp(dot(hitN, -L), 0.0, 1.0);
    return vec4(hitCol * giW * intensity, ao);
#else
    return vec4(0.0, 0.0, 0.0, ao);
#endif
}
void main() {
    float depth;
    vec3 normal;
    getDepthNormal(vUv, depth, normal);
    if (depth > 0.99) { gl_FragColor = vec4(0.0); return; }
    vec3 screenPos = vec3(vUv, depthToViewZ(depth));
    vec4 gi = calculateGI(8.0, screenPos, normal, 1.0);
    if (rayCount > 1.5) gi = max(gi, calculateGI(2.0, screenPos, normal, 0.4));
    if (rayCount > 2.5) gi = max(gi, calculateGI(3.0, screenPos, normal, 1.5));
    gi.a = clamp(gi.a, 0.0, 1.0);
    gi.rgb = clamp(gi.rgb, vec3(0.0), vec3(3.0));
    if (frameCount2 < 3.0) { gl_FragColor = gi; return; }
    gl_FragColor = (gi + texture2D(tLastThis, vUv) * frameCount2) / (frameCount2 + 1.0);
}
`,
            depthWrite: false,
            depthTest: false,
        })
        this._quad = createFullscreenBlitQuad(this.material)
    }

    setSize(w, h) {
        this.ssgiTarget.setSize(w, h)
    }

    dispose() {
        this.ssgiTarget.dispose()
        this.material.dispose()
        this._quad.mesh.geometry.dispose()
    }
}

/**
 * Screen-Space Contact Shadows extension injected directly into direct directional/spot shadow lookups.
 */
export class AurumSSContactShadowsExtension {
    constructor(opts = {}) {
        this.enabled = opts.enabled ?? true
        this.uniforms = {
            tNormalDepth: { value: null },
            sscsRadius: { value: opts.radius ?? 0.015 },
            sscsIntensity: { value: opts.intensity ?? 1.0 },
            sscsTolerance: { value: opts.tolerance ?? 1.5 },
            sceneBoundingRadius: { value: opts.boundingRadius ?? 2.5 },
            cameraNearFar: { value: new Vector2(0.08, 180) },
            cameraPositionWorld: { value: new Vector3() },
            frameCount: { value: 0 },
        }
    }

    isCompatible(mat) {
        return Boolean(mat?.isMeshStandardMaterial || mat?.isMeshPhysicalMaterial)
    }

    computeCacheKey() {
        return `sscs:${this.enabled ? 1 : 0}`
    }

    shaderExtender(shader) {
        if (!this.enabled) return
        shader.fragmentShader = replaceOrPrepend(shader.fragmentShader, '#include <shadowmap_pars_fragment>', `
${GLSL_NOISE_HELPERS}${GLSL_CAMERA_HELPERS}${GLSL_DEPTH_UNPACK_HELPERS}${GLSL_SSRT_RAYMARCH}
uniform float sscsRadius;
uniform float sscsIntensity;
uniform float sscsTolerance;
uniform float sceneBoundingRadius;
uniform vec3 cameraPositionWorld;
uniform float frameCount;
float evalSSContactShadow(vec3 lightDirView) {
    vec3 rayOriginView = -vViewPosition;
    float rnd = interleavedGradientNoise(gl_FragCoord.xy, frameCount + 34.0);
    float camDist = length(cameraPositionWorld);
    float rad = mix((camDist + sceneBoundingRadius) + rayOriginView.z, -rayOriginView.z - max(0.0, camDist - sceneBoundingRadius), rnd * 0.5 + 0.5) * sscsRadius;
    vec3 state = vec3(1.0, (rnd + 0.5) / 3.0, 2.0);
    traceScreenRay(rayOriginView, normalize(lightDirView) * rad, sscsTolerance * rad * 2.0, state, 3);
    return state.z > 0.99 ? 1.0 : clamp(state.z * state.z * (1.0 - sscsIntensity), 0.0, 1.0);
}
`, 'append')
        shader.fragmentShader = shader.fragmentShader.replace(
            'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;',
            'directLight.color *= ( directLight.visible && receiveShadow ) ? min(getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ), evalSSContactShadow(directLight.direction)) : 1.0;'
        )
    }

    get extraUniforms() {
        return this.uniforms
    }
}

/**
 * Equirectangular HDRi Ground-Projected Hemisphere Shader Material (worldRadius, tripodHeight, originPosition).
 */
export function createHDRiGroundDomeMaterial(envTexture, { worldRadius = 100, tripodHeight = 10, originPosition = [0, 0, 0], intensity = 1.0 } = {}) {
    return new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        uniforms: {
            tEnv: { value: envTexture },
            worldRadius: { value: worldRadius },
            tripodHeight: { value: tripodHeight },
            originPosition: { value: new Vector3(...originPosition) },
            envIntensity: { value: intensity },
        },
        vertexShader: `
varying vec3 vWorldDirection;
void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDirection = wp.xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position.z = gl_Position.w;
}
`,
        fragmentShader: `
uniform sampler2D tEnv;
uniform float worldRadius;
uniform float tripodHeight;
uniform vec3 originPosition;
uniform float envIntensity;
varying vec3 vWorldDirection;
#ifndef PI
#define PI 3.141592653589793
#endif
float intersectPlane1(vec3 r0, vec3 rd, vec3 n, vec3 p0) {
    float t = dot(p0 - r0, n) / (dot(n, rd) + 1e-6);
    return t < 0.0 ? 1000.0 : t;
}
float intersectSphere1(vec3 ro, vec3 rd, vec3 sph, float rad) {
    vec3 oc = ro - sph;
    float b = dot(oc, rd);
    float c = dot(oc, oc) - rad * rad;
    float h = b * b - c;
    return h < 0.0 ? h : -b + sqrt(h);
}
vec3 hdriProject() {
    vec3 p = normalize(vWorldDirection - cameraPosition);
    vec3 camPos = cameraPosition;
    camPos.y -= tripodHeight;
    float t = intersectSphere1(camPos, p, originPosition, worldRadius);
    if (t > 0.0) {
        float t2 = intersectPlane1(camPos, p, vec3(0.0, -1.0, 0.0), originPosition + vec3(0.0, -tripodHeight, 0.0));
        p = normalize((camPos + min(t, t2) * p) / worldRadius);
    } else {
        p = vec3(0.0, 1.0, 0.0);
    }
    return p;
}
void main() {
    vec3 d = hdriProject();
    vec2 uv = vec2(atan(d.z, d.x) / (2.0 * PI) + 0.5, asin(clamp(d.y, -1.0, 1.0)) / PI + 0.5);
    gl_FragColor = vec4(texture2D(tEnv, uv).rgb * envIntensity, 1.0);
}
`,
    })
}

/**
 * Filmic Post-Processing Shader Snippets & Material Factories (Vignette, Grain, Chromatic Aberration).
 */
export const POST_EXTENSION_SHADERS = {
    vignette: {
        uniforms: () => ({ tDiffuse: { value: null }, power: { value: 0.5 }, bgcolor: { value: new Color(0x000000) } }),
        fragmentShader: `
uniform sampler2D tDiffuse;
uniform float power;
uniform vec3 bgcolor;
varying vec2 vUv;
void main() {
    vec4 color = texture2D(tDiffuse, vUv);
    vec2 uv = vUv * (1.0 - vUv);
    float vig = pow(abs(uv.x * uv.y * 16.0), power);
    gl_FragColor = vec4(mix(color.rgb, bgcolor, 1.0 - vig), color.a);
}
`,
    },
    filmicGrain: {
        uniforms: () => ({ tDiffuse: { value: null }, grainIntensity: { value: 10.0 }, grainMultiply: { value: false } }),
        fragmentShader: `
uniform sampler2D tDiffuse;
uniform float grainIntensity;
uniform bool grainMultiply;
varying vec2 vUv;
void main() {
    vec4 color = texture2D(tDiffuse, vUv);
    float x = (vUv.x + 4.0) * (vUv.y + 4.0) * 10.0;
    float g = (mod((mod(x, 13.0) + 1.0) * (mod(x, 123.0) + 1.0), 0.01) - 0.005) * grainIntensity;
    color.rgb = grainMultiply ? color.rgb * vec3(1.0 - g) : color.rgb + vec3(g);
    gl_FragColor = color;
}
`,
    },
    chromaticAberration: {
        uniforms: () => ({ tDiffuse: { value: null }, aberrationIntensity: { value: 0.01 } }),
        fragmentShader: `
uniform sampler2D tDiffuse;
uniform float aberrationIntensity;
varying vec2 vUv;
void main() {
    vec2 distFromCenter = vUv - 0.5;
    vec2 aberrated = aberrationIntensity * pow(abs(distFromCenter), vec2(2.0));
    vec4 baseCol = texture2D(tDiffuse, vUv);
    float r = texture2D(tDiffuse, vUv + aberrated).r;
    float b = texture2D(tDiffuse, vUv - aberrated).b;
    gl_FragColor = vec4(r, baseCol.g, b, baseCol.a);
}
`,
    },
}

// ---------------------------------------------------------------------------
// 3. Damped Gyro / Pointer Parallax Camera Controller
// ---------------------------------------------------------------------------

/**
 * Exponentially damped off-axis frustum & view-position parallax controller.
 */
export class AurumParallaxCameraController {
    constructor(camera, { sensitivity = 0.5, damping = 0.5, invert = false, focalPoint = [0, 0, 0] } = {}) {
        this.camera = camera
        this.sensitivity = sensitivity
        this.damping = damping
        this.invert = invert
        this.focalPoint = new Vector3(...focalPoint)
        this._basePos = camera ? camera.position.clone() : new Vector3(0, 0, 5)
        this._offX = 0
        this._offY = 0
        this._targetNorm = new Vector2(0, 0)
        this._focalDistance = 5.0
        this._origUpdateProj = camera?.updateProjectionMatrix?.bind(camera) || null
    }

    setNormalizedPointer(nx, ny) {
        this._targetNorm.set(Math.max(-1, Math.min(1, nx)), Math.max(-1, Math.min(1, ny)))
    }

    update(dtSec = 0.016, lookTarget = this.focalPoint) {
        const cam = this.camera
        if (!cam) return
        const dir = new Vector3()
        cam.getWorldDirection(dir)
        this._focalDistance = Math.max(0.1, this.focalPoint.clone().sub(this._basePos).dot(dir))

        const decay = Math.max(0.001, this.damping * 0.2)
        const alpha = 1 - Math.exp(-Math.max(0.001, dtSec) / decay)
        const s = this.sensitivity * (this.invert ? -1 : 1)
        this._offX += (this._targetNorm.x * s - this._offX) * alpha
        this._offY += (this._targetNorm.y * s - this._offY) * alpha

        const m = cam.matrixWorld.elements
        const right = new Vector3(m[0], m[1], m[2])
        const up = new Vector3(m[4], m[5], m[6])
        cam.position.copy(this._basePos).addScaledVector(right, this._offX).addScaledVector(up, this._offY)
        cam.lookAt(lookTarget)

        // Asymmetric frustum counter-shift around focal plane
        const near = cam.near
        const halfH = (near * Math.tan(0.5 * (cam.fov * Math.PI) / 180)) / (cam.zoom || 1)
        const halfW = cam.aspect * halfH
        const left = -halfW - (this._offX * near) / this._focalDistance
        const top = halfH - (this._offY * near) / this._focalDistance
        cam.projectionMatrix.makePerspective(left, left + 2 * halfW, top, top - 2 * halfH, near, cam.far)
        cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    }

    dispose() {
        if (this.camera && this._origUpdateProj) {
            this.camera.updateProjectionMatrix = this._origUpdateProj
            this.camera.updateProjectionMatrix()
        }
    }
}

// ---------------------------------------------------------------------------
// 4. CAD Band Cross-Section Volume, Groove Cutout & Carat Physics Engine
// ---------------------------------------------------------------------------

/** Round brilliant girdle diameter (mm) -> carat weight lookup table. */
export const ROUND_MM_TO_CARAT_LUT = [
    [0.9, 0.004], [1.0, 0.005], [1.1, 0.0065], [1.2, 0.008], [1.25, 0.009],
    [1.3, 0.01], [1.4, 0.012], [1.5, 0.015], [1.6, 0.018], [1.7, 0.022],
    [1.8, 0.025], [1.9, 0.03], [2.0, 0.035], [2.1, 0.037], [2.2, 0.04],
    [2.3, 0.046], [2.4, 0.05], [2.5, 0.06], [2.6, 0.07], [2.7, 0.08],
    [2.8, 0.09], [2.9, 0.1], [3.0, 0.11], [3.25, 0.13], [3.5, 0.17],
    [3.75, 0.21], [4.0, 0.25], [4.25, 0.31], [4.5, 0.36], [4.75, 0.44], [5.0, 0.5],
]

export const BAND_ALLOY_DENSITIES = {
    'yellow/10k': { code: '10KY', name: '10K Yellow Gold', fineness: 417, density: 11.57 },
    'white/10k': { code: '10KW', name: '10K White Gold', fineness: 417, density: 11.07 },
    'rose/10k': { code: '10KR', name: '10K Rose Gold', fineness: 417, density: 11.59 },
    'yellow/14k': { code: '14KY', name: '14K Yellow Gold', fineness: 585, density: 13.07 },
    'white/14k': { code: '14KW', name: '14K White Gold', fineness: 585, density: 12.61 },
    'rose/14k': { code: '14KR', name: '14K Rose Gold', fineness: 585, density: 13.26 },
    'yellow/18k': { code: '18KY', name: '18K Yellow Gold', fineness: 750, density: 15.58 },
    'white/18k': { code: '18KW', name: '18K White Gold', fineness: 750, density: 14.64 },
    'rose/18k': { code: '18KR', name: '18K Rose Gold', fineness: 750, density: 15.18 },
    'yellow/22k': { code: '22KY', name: '22K Yellow Gold', fineness: 916, density: 17.7 },
    platinum: { code: 'PT950', name: 'Platinum 950', fineness: 950, density: 20.7 },
    palladium: { code: 'PD950', name: 'Palladium 950', fineness: 950, density: 12.0 },
    silver: { code: 'AG925', name: 'Sterling Silver 925', fineness: 925, density: 10.4 },
}

export function roundMmToCarat(mm) {
    const first = ROUND_MM_TO_CARAT_LUT[0]
    const last = ROUND_MM_TO_CARAT_LUT[ROUND_MM_TO_CARAT_LUT.length - 1]
    if (mm <= first[0]) return +(first[1] * Math.pow(mm / first[0], 3)).toFixed(4)
    if (mm >= last[0]) return +(last[1] * Math.pow(mm / last[0], 3)).toFixed(4)
    for (let i = 0; i < ROUND_MM_TO_CARAT_LUT.length - 1; i++) {
        const [m0, c0] = ROUND_MM_TO_CARAT_LUT[i]
        const [m1, c1] = ROUND_MM_TO_CARAT_LUT[i + 1]
        if (mm >= m0 && mm <= m1) {
            return +(c0 + ((c1 - c0) * (mm - m0)) / (m1 - m0)).toFixed(4)
        }
    }
    return 0
}

/** Sutherland-Hodgman polygon clipping between [xMin, xMax]. */
export function clipPolygonIntervalX(poly, xMin, xMax) {
    const clipHalf = (pts, inside, intersect) => {
        const out = []
        for (let i = 0; i < pts.length; i++) {
            const a = pts[i]
            const b = pts[(i + 1) % pts.length]
            const ia = inside(a), ib = inside(b)
            if (ia) out.push(a)
            if (ia !== ib) out.push(intersect(a, b))
        }
        return out
    }
    const crossX = (a, b, xTarget) => {
        const t = (xTarget - a.x) / (b.x - a.x)
        return { x: xTarget, y: a.y + (b.y - a.y) * t }
    }
    let res = clipHalf(poly, (p) => p.x >= xMin, (a, b) => crossX(a, b, xMin))
    if (res.length) res = clipHalf(res, (p) => p.x <= xMax, (a, b) => crossX(a, b, xMax))
    return res
}

/** Green's theorem 2D polygon area and centroid. */
export function computePolygonAreaCentroid(poly) {
    let area = 0, cx = 0, cy = 0
    for (let i = 0; i < poly.length; i++) {
        const a = poly[i]
        const b = poly[(i + 1) % poly.length]
        const cross = a.x * b.y - b.x * a.y
        area += cross
        cx += (a.x + b.x) * cross
        cy += (a.y + b.y) * cross
    }
    area /= 2
    if (Math.abs(area) < 1e-12) return { area: 0, cx: 0, cy: 0 }
    return { area, cx: cx / (6 * area), cy: cy / (6 * area) }
}

/** Pappus's 2nd centroid theorem volume of revolution in mm^3 over [xMin, xMax]. */
export function computeRevolvedZoneVolumeMm3(profilePoints, referenceRadiusMm, xMin, xMax) {
    const clipped = clipPolygonIntervalX(profilePoints, xMin, xMax)
    if (clipped.length < 3) return 0
    const { area, cy } = computePolygonAreaCentroid(clipped)
    return Math.abs(area) * 2 * Math.PI * (referenceRadiusMm + cy)
}

/** Sample upper profile envelope Y(x) for groove cutout subtraction. */
function sampleProfileTopY(profilePoints, x) {
    let maxY = -Infinity
    for (let i = 0; i < profilePoints.length; i++) {
        const a = profilePoints[i]
        const b = profilePoints[(i + 1) % profilePoints.length]
        if ((a.x - x) * (b.x - x) > 0) continue
        if (Math.abs(b.x - a.x) < 1e-9) {
            maxY = Math.max(maxY, a.y, b.y)
            continue
        }
        const t = (x - a.x) / (b.x - a.x)
        if (t >= -1e-9 && t <= 1 + 1e-9) {
            maxY = Math.max(maxY, a.y + (b.y - a.y) * t)
        }
    }
    return Number.isFinite(maxY) ? maxY : 0
}

/** 200-slice numerical integration of V-groove, U-groove, or square groove volume (mm^3). */
export function computeGrooveCutoutVolumeMm3(profilePoints, refRadiusMm, centerX, kind, widthMm, depthMm, zMin, zMax) {
    const u0 = Math.max(centerX - widthMm / 2, zMin)
    const u1 = Math.min(centerX + widthMm / 2, zMax)
    if (u1 <= u0) return 0
    const slices = 200
    const dx = (u1 - u0) / slices
    const halfW = widthMm / 2
    let vol = 0
    for (let i = 0; i < slices; i++) {
        const x = u0 + (i + 0.5) * dx
        const off = Math.abs(x - centerX)
        const gDepth = off >= halfW ? 0
            : kind === 'v' ? depthMm * (1 - off / halfW)
            : kind === 'square' ? depthMm
            : depthMm * Math.sqrt(Math.max(0, 1 - (off / halfW) ** 2))
        const topY = sampleProfileTopY(profilePoints, x)
        const cut = Math.min(gDepth, Math.max(topY + refRadiusMm, 0))
        if (cut > 0) vol += 2 * Math.PI * (refRadiusMm + topY - cut / 2) * cut * dx
    }
    return vol
}

/** Compute net zone alloy volumes, weights (grams), groove deductions, and stone totals for a multi-zone band. */
export function computeRingBandManufactureMetrics(spec) {
    const {
        profilePoints,
        referenceRadiusMm = 9.0,
        widthMm = 4.0,
        zoneMetals = ['yellow/18k'],
        zoneRatios = null,
        grooves = [],
        stoneCount = 0,
        stoneGirdleMm = 1.5,
    } = spec
    const ratios = Array.isArray(zoneRatios) && zoneRatios.length === zoneMetals.length ? zoneRatios : zoneMetals.map(() => 1)
    const totalRatio = ratios.reduce((s, v) => s + v, 0) || 1
    let cur = -widthMm / 2
    const zones = ratios.map((r, i) => {
        const x1 = i === ratios.length - 1 ? widthMm / 2 : cur + (widthMm * r) / totalRatio
        const bounds = [cur, x1]
        cur = x1
        const metal = BAND_ALLOY_DENSITIES[String(zoneMetals[i]).toLowerCase()] || BAND_ALLOY_DENSITIES['yellow/18k']
        const grossMm3 = computeRevolvedZoneVolumeMm3(profilePoints, referenceRadiusMm, bounds[0], bounds[1])
        let grooveMm3 = 0
        for (const g of grooves) {
            grooveMm3 += computeGrooveCutoutVolumeMm3(profilePoints, referenceRadiusMm, g.centerX, g.kind || 'v', g.widthMm, g.depthMm, bounds[0], bounds[1])
        }
        const netCm3 = Math.max(0, grossMm3 - grooveMm3) / 1000
        return {
            index: i,
            boundsMm: bounds,
            widthMm: +(bounds[1] - bounds[0]).toFixed(4),
            alloy: metal,
            grossVolumeCm3: +(grossMm3 / 1000).toFixed(5),
            grooveVolumeCm3: +(grooveMm3 / 1000).toFixed(5),
            netWeightGrams: +(netCm3 * metal.density).toFixed(3),
            netWeightDwt: +((netCm3 * metal.density) / 1.55517384).toFixed(3),
        }
    })
    const perStoneCarat = stoneCount > 0 ? roundMmToCarat(stoneGirdleMm) : 0
    return {
        zones,
        totalNetWeightGrams: +zones.reduce((s, z) => s + z.netWeightGrams, 0).toFixed(3),
        stoneCount,
        totalCarat: +(perStoneCarat * stoneCount).toFixed(4),
    }
}

// ---------------------------------------------------------------------------
// 5. Smart Configurator Slot / SKU Token Canonicalizer & Matcher
// ---------------------------------------------------------------------------

export const JEWELRY_SLOT_ALIASES = {
    '4 prong': ['pl4', 'pl'],
    '6 prong': ['pl6'],
    halo: ['h', 'halo'],
    'hidden halo': ['hh'],
    'secret hidden halo': ['hhs'],
    bezel: ['bz', 'sbz'],
    'secret bezel': ['sbz'],
    pave: ['pave'],
    'u-pave': ['upave'],
    'french pave': ['french'],
    'white gold': ['white', 'whitegold'],
    'yellow gold': ['yellow', 'yellowgold', 'gold'],
    'rose gold': ['rose', 'rosee', 'rosegold'],
    'white diamond': ['diamond'],
    'blue sapphire': ['sapphire', 'bluesapphire'],
    sapphire: ['sapphire', 'bluesapphire'],
    tanzanite: ['tansanite', 'tanzanite'],
}

const IGNORED_CAD_TOKENS = new Set(['glb', 'gltf', 'hd', 'head', 'sh', 'shank', 'gold', '14k', '18k', '10k', 'metal', 'gem'])

export function normalizeJewelryToken(str) {
    return String(str ?? '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
}

export function extractCaratSearchCodes(label) {
    const m = normalizeJewelryToken(label).match(/^([\d.]+)\s*ct$/)
    if (!m) return []
    const n = parseFloat(m[1])
    return [String(Math.round(n * 10)).padStart(2, '0'), `${n}ct`, String(Math.round(n * 100)).padStart(3, '0')]
}

export function tokenizeAssetLabel(str) {
    const isHexHash = (t) => /^[0-9a-f]{8,}$/.test(t) && /\d/.test(t)
    return normalizeJewelryToken(str)
        .replace(/\.(glb|gltf)\b/g, ' ')
        .split(/[^a-z0-9.]+/)
        .filter((t) => t && !isHexHash(t))
}

export function matchVariationByLabel(candidates = [], queryLabel = '') {
    const qNorm = normalizeJewelryToken(queryLabel)
    const exactIdx = candidates.findIndex(
        (c) => normalizeJewelryToken(String(c.title || c.name || '').replace(/\.(glb|gltf)$/i, '')) === qNorm
    )
    if (exactIdx >= 0) return exactIdx

    const aliases = [...(JEWELRY_SLOT_ALIASES[qNorm] || []), ...extractCaratSearchCodes(queryLabel)]
    const qWords = tokenizeAssetLabel(queryLabel).filter((w) => !IGNORED_CAD_TOKENS.has(w))
    return candidates.findIndex((c) => {
        const tokens = tokenizeAssetLabel(`${c.name ?? ''} ${c.title ?? ''}`)
        if (aliases.some((a) => tokens.includes(a))) return true
        return qWords.length > 0 && qWords.every((w) => tokens.includes(w))
    })
}
