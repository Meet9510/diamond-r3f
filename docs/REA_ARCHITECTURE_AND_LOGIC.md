# iJewel3D Playground — Reverse Engineering & Architecture Report

> **Strict Isolation:** All extracted assets, analysis scripts, documentation, and the standalone Playground implementation live exclusively inside `d:\aurum studio ne\ijewel-playground-re\`. `d:\aurum studio ne\diamond-r3f-master` is completely untouched.

---

## 1. Analyzed Source Packages
1. **`bundle-0.22.0.js`** (`3,163,946` bytes): WebGi v0.22.0 runtime (`CoreViewerApp`, `CoreEditorApp`, Three.js r157+ core, 98 plugins, post-processing passes, and Pixotronics preset references).
2. **`bundle-types-0.22.0.tgz`** (`@types/webgi` v0.22.0): Complete TypeScript definitions for core classes, `ShadowMapBaker`, `BaseGroundPlugin`, `GroundPlugin`, `RandomizedDirectionalLight`, `DiamondPlugin`, `DiamondMaterial`, `GemRefractionPlugin`, `PresetLibraryPlugin`, `MaterialConfiguratorPlugin`, and `SSBevelPlugin`.
3. **`bundle.nowebgi.iife.js`** (`2,255,648` bytes): `@ijewel3d/mini-viewer` IIFE wrapper integrating `IjewelAPI`, `MaterialConfigurator`, `ModelStage`, `Gem/Metal` slot naming conventions, and Try-On hooks.
4. **`ijewel3d-mini-viewer-0.6.27.tgz`**: Package structure, `@nextui-org/react` + Tailwind + Vite configuration, and `ViewerComponent`/`Configurator` type definitions.
5. **Live Playground Inspection (`https://ijewel3d.com/drive/files/OoWVzA9IQJ6As0oyCKbYHg/playground`)**:
   - **Test Asset:** `ring_9477afa877.glb` (`25°` FOV camera at `[0, 0, 10]`, target `[0, 0, 0]`)
   - **Default Metal Env:** `env_metal_001_d2d0db229a.exr` (`environmentIntensity: 1`, `fixedEnvMapDirection: true`)
   - **Default Gem Env:** `env_gem_002_be2643e1ec.exr` (`forceSceneEnvMap: false`)
   - **Collected Local Catalog (`collected-assets/ijewel-catalog/`):**
     - `environments/`: **76 EXRs** + 76 PNG thumbnails
     - `gem-environments/`: **24 EXRs** + 24 PNG thumbnails
     - `backgrounds/`: **64 SVGs/WEBPs/JPGs/PNGs** + thumbnails
     - `grounds/`: **15 Ground `.json` presets** + thumbnails + `ground_alphamap_78d256b73b.png`
     - `vjsons/`: **34 Studio `.vjson` scene configs** + thumbnails (`ss-001`..`ss-032`)
     - `materials/`: **106 Gem `.dmat`**, **102 Metal `.pmat`**, **42 Ceramic `.pmat`**, **34 Pearl `.pmat`**, **40 Other** + thumbnails
     - `stages/`: **24 Stage `.glb` models** + all **104 thumbnails**
     - `onbody/`: **24 On-Body try-on backdrops**
     - `models/`: `ring_9477afa877.glb`

---

## 2. Decoded 16-Pass Render Pipeline
Captured verbatim from `window.webGiViewers[0].renderer`:
```
["gbuffer", "ssrtgi", "ssr", "outline", "gemRefractionBuffer", "ssao",
 "velocityBuffer", "normalBuffer", "ssBevel", "render", "frameFade",
 "depthOfField", "taa", "progressive", "bloom", "combinedPost"]
```

### Default Live Playground Parameters
- **Renderer:** `useRgbm: true`, `useGBufferDepth: true`, `shadowMapEnabled: true`, `shadowMapType: PCFShadowMap (1)`
- **Camera:** `PerspectiveCamera(fov=25)`, `position=[0,0,10]`, `target=[0,0,0]`, `OrbitControls(damping=0.08, zoomSpeed=0.15, rotateSpeed=2, minDistance=0.35, maxDistance=1000)`
- **Tonemap (`TonemapPlugin`):** `ACESFilmic (4)`, `tonemapBackground: true`, `exposure: 1`, `saturation: 1`, `contrast: 1`
- **Bloom (`BloomPlugin`):** `threshold: 2`, `softThreshold: 0.5`, `intensity: 0.2`, `bloomIterations: 4`, `radius: 0.6`, `power: 1`
- **SSAO (`SSAOPlugin`):** `intensity: 0.25`, `occlusionWorldRadius: 1`, `bias: 0.001`, `falloff: 1.3`, `smoothEnabled: true`, `edgeSharpness: 0.1`
- **SSReflection (`SSReflectionPlugin`):** `intensity: 1`, `power: 1.1`, `tolerance: 0.5`, `stepCount: 16`, `maskFrontRays: true`, `maskFrontFactor: -0.2`
- **TAA & Progressive:** `feedBack: [0.88, 0.97]`, `maxFrameCount: 32`, `jitter: true`

---

## 3. Deep Engine Mechanics Reconstructed

### A. `DiamondPlugin` + `DiamondMaterial`
1. **Negative Volume & PCA Alignment (`FC`)**:
   - Computes signed tetrahedral volume `dot(v0, cross(v1, v2)) / 6`. If negative, flips normals automatically so facets point outward.
   - Computes center of mass (`com`) vs vertex centroid (`center`) and eigenvector basis (`modelOffsetMatrix` scaled by `boundingSphere.radius`) so ray tracing operates inside normalized local space regardless of CAD scaling/rotation.
2. **Normals Capture Map (`_normalsCaptureMap`)**:
   - Captures internal facet normals & normalized distances into a CubeMap texture (`normalsCaptureMap`) from the diamond's center.
3. **Multi-Bounce Internal Ray Tracing**:
   - Front surface computes Fresnel specular from `refractiveIndex` (`2.4`–`2.6`) against `gemEnvMap` (un-convolved equirectangular HDR for razor-sharp facet glints).
   - Refracts RGB channels separately using `dispersion` (`~0.01`–`0.015`).
   - Traces up to `rayBounces` (`5`) internal bounces inside the captured facet hull, applying Total Internal Reflection, Beer-Lambert color absorption (`absorptionFactor`), `squashFactor`, `geometryFactor`, `gammaFactor`, and `boostFactors`.
4. **Slot Mapping (`MaterialConfigurator` / Playground)**:
   - Gem slots: `Gem 01..05`, `Diamond`, `Gem` (assigned `1-gem-diamond-white-1.dmat` by default).
   - Metal slots: `Metal 01..05`, `Head`, `Metal` (assigned `1-metal-whitegold-polished.pmat` by default).

### B. `GroundPlugin` + `ShadowMapBaker` + `FSShadowMaterial` + `Reflector2`
1. **Progressive Stochastic Shadow Baking (`ShadowMapBaker_zU` + `FSShadowMaterial_kU`)**:
   - Uses a `RandomizedDirectionalLight` (`intensity: 10`, `1024x1024`, `radius: 10`, `frustumSize: 4`, `direction: [0.192, 0.962, 0.192]`, `spread: 0.9`, `focus: 1`, `distanceScale: 20`).
   - Each frame `1..400` jitters the light position inside a cone around `direction` and draws the shadow receiver plane in UV-space (`gl_Position = vec4(uv*2.-1., 0, 1.)`).
   - `FSShadowMaterial` adds `1/512` dithering to `getShadowMask()` and accumulates moving average `mix(last, shadow, max(1/maxFrameNumber, 1/frameNumber))` packed as RGBA depth.
2. **Ground Shader Modes & Vignette Blending**:
   - `groundMapMode`: `'aoMap'` (ambient occlusion contact darkening), `'map'` (diffuse multiply + shadow-only alpha), or `'alphaMap'` (`ground_alphamap_78d256b73b.png` / baked alpha mask).
   - `alphaVignette` (`axis: 'xy'`): computes radial UV fade `pow(clamp(1.0 - 2.0 * (2.0 * length(0.5 - vUv.xy) - 0.5), 0.0, 1.0), 1.5)` so the `8x8` ground plane melts invisibly into the studio background without hard square edges!
   - `postTonemap: true` (`tonemapGround: true`) + `Tonemap.tonemapBackground: true` ensures `#ffffff` ground matches `#ffffff` background seamlessly.
3. **Planar Ground Reflections (`Reflector2_GU`)**:
   - Renders mirrored virtual camera pass (`visible = false` on ground) clipped via oblique projection matrix into `_renderTarget`, then samples blurred mip-mapped reflection via 16-tap rotated Poisson disk (`getReflectionColor(roughness)`).
