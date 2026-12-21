# Aurum Studio 3D — Deep REA Package Research & Photorealistic 3D Upgrade Report

**Scope**: Static REA inspection of WebGi (`bundle-0.22.0.js`, `bundle-types-0.22.0`), `@ijewel3d/mini-viewer` (`bundle.nowebgi.iife.js`, `ijewel3d-mini-viewer-0.6.27`), extracted `vjson` presets (`ss-001`–`ss-032`), `catalog-manifest.json`, and audit of the current pure-Three.js engine in `playground-app/src/engine/`.  
**REA Evidence IDs**:
- `ev_4e89c1e75275f9da7a0b1672ed427db5955ef18b5d7d72afd96c4322636b7dae` (`re-extracted`, directory `sha256: 5f7874cb...`) / view `ev_506c5bfbe4397640e0e67784f18ff9ecf5b8b78c5cd03bea35d0cfdf7ab737be`
- `ev_318559357737ca661c8ecdb3f778f1d1502f8c4ddfd52d51349eea65bde70fa8` (`mini-viewer/package/dist`, `sha256: 37d625e0...`) / view `ev_9d7c5aea648c0379c280752505489cd2c51fd5bd64702a13ec0a36914e54eec3`

---

## 1. Root Causes: Why Current Renders Feel "2D" & Less Photorealistic

Inspecting `playground-app/src/engine/` against the extracted WebGi/iJewel3D subsystems and the reference photography collage (`media_1797860210469_bb9a8397.jpg`) reveals five concrete technical gaps:

1. **Flat 2D Backdrop + Single Infinite Ground Plane (No True 3D Stages)**:
   - `AurumJewelEngine.jsx` renders only the jewelry mesh on a flat horizontal `StudioGround` over a 2D `CanvasTexture` / color background.
   - In contrast, `catalog-manifest.json` defines **`104` `ModelStage` 3D prop stages** (`box-beige.glb`, `box-black.glb`, `ringbox-beige-vertical.glb`, `column-marble.glb`, `podium-arches.glb`, `showcase-wave-wall.glb`, `showcase-stone-wall.glb`, etc.), alongside **`HDRiGroundPlugin`** (`worldRadius`, `tripodHeight`, `originPosition`) and **`WaveGroundPlugin`** (`noiseScale`, `amplitude`) for sculpted 3D silk/velvet/sand waves and seamless 3D room-dome projection.
2. **Stubbed Post-Processing Passes (`PostPipeline.js` vs `PluginManager.js`)**:
   - `PluginManager.js` exposes `updateDepthOfField`, `updateSSBevel`, `updateSSContactShadows`, `updateTemporalAA`, and `updateProgressive`, which toggle state flags on `viewer.post.state`, **but `PostPipeline.js` does not execute DoF, SSBevel, SSContactShadows, or Progressive/TAA passes**.
   - Meanwhile, extracted `vjson` presets like `ss-031.vjson` and `ss-025.vjson` rely heavily on:
     - `DepthOfFieldPlugin` (`nearFarBlurScale`, `focalDepthRange`, optical bokeh isolating the ring from background props),
     - `SimpleBackgroundEnvUiPlugin2` (`ssbevelEnabled: true`, `ssbevelIntensity: 0.41` for crisp micro-highlight catchlights along prongs and edges),
     - `Bloom` tuned to tight HDR peaks (`threshold: 2`, `softThreshold: 0.03`, `power: 7.94` in `ss-025.vjson` — sparkling star glints without muddying metal),
     - `FilmicGrain` + subtle `ChromaticAberration` (`ss-031.vjson`).
3. **Diamond Optical Shader Limitations (`DiamondShader.js`)**:
   - **Hardcoded Fresnel `n = 2.4`**: `getRefractionColor` and `main()` hardcode `f0 = (2.4 - 1.0)/(2.4 + 1.0)` even when rendering Colored Sapphires (`IOR 1.77`), Emeralds (`IOR 1.58`), Moissanite (`IOR 2.65`), or Morganite/Aquamarine (`IOR 1.57`).
   - **Discrete 3-Tap R/G/B Dispersion**: `SampleSpecularContribution(dir1/dir0/dir2)` samples only 3 discrete wavelengths, creating harsh R/G/B fringes at higher dispersion instead of smooth spectral fire. Using **5-band spectral weighting** (`R, Y, G, C, B`) yields authentic rainbow scintillation.
   - **Roughness Ignored on `ENV_MAP_TYPE == 1`**: `AurumJewelEngine.jsx` passes equirectangular textures (`ENV_MAP_TYPE == 1`) directly to `DiamondMaterial`, where `texture2D(envMap, cartesianToPolar(direction))` cannot easily filter blurry/silky inclusions vs crisp HDR peaks without LOD/cubemap or explicit mip bias + contrast curves.
   - **Facet Contrast & Pavilion Fire**: Adding Beer-Lambert path extinction calibration, dynamic specular Fresnel (`(refractiveIndex - 1)^2 / (refractiveIndex + 1)^2`), crisp table reflection + Hearts-and-Arrows dark-arrow contrast, and subtle **procedural ground caustics** under the stone dramatically increases photorealism.
4. **Unused `GEM_CUTS` & Limited Jewelry Designs**:
   - `presets.js` lists 8 `GEM_CUTS` (`round`, `marquise`, `oval`, `emerald-cut`, `pear`, `cushion`, `princess`, `radiant`) with **0 runtime references** across `src/`, and only `5` `.glb` models in `STUDIO_MODELS`.
   - Parametric precision-faceted gem geometry builders (`Round Brilliant`, `Oval`, `Emerald Step-Cut`, `Radiant`, `Pear`, `Marquise`, `Cushion`, `Princess`, `Asscher`, `Heart`) + multi-style ring settings (`Solitaire Cathedral`, `Hidden Halo Pavé`, `Toi-et-Moi Two-Stone`, `Three-Stone Trilogy`, `East-West Bezel`, `Twisted Vine Pavé`) solve both **diamond designs** and **optical comparison across cuts**.
   - `catalog-manifest.json` (`matPresets.gem`: **106 presets**) also reveals deeper color/optical families: GIA D–T grade scale, Canary/Champagne/Cognac/Chocolate Diamonds, Fancy Vivid Pink/Blue/Green, Kashmiri Sapphire, Pigeon-Blood Ruby, Colombian Jardin Emerald, Alexandrite, Paraiba Tourmaline, Tanzanite, Black Diamond.
5. **Snapshot Pipeline (`CanvasSnipperPlugin`)**:
   - Editorial photography (like the uploaded reference grid: warm linen drape, dark walnut & emerald velvet cushion, matte black pedestal, sunlit radiant solitaire packshot, top-down studio banner) needs **staged 3D lighting + camera presets + progressive accumulation wait (`waitForProgressive` / hi-res supersampled export) + aspect-ratio framing (`1:1`, `4:5`, `16:9`, `Free`)**.

---

## 2. Sandbox Architecture Plan (Isolated From Main Project)

Per instruction (`dont implement dirctly into main proj first verify sandbox then stop untill i tell you`), all work will live in an isolated sandbox (`playground-app/sandbox.html` + `playground-app/src/sandbox/`) leaving `index.html`, `src/main.jsx`, `src/engine/AurumJewelEngine.jsx`, `src/frontend/*`, and `diamond-r3f-master/*` completely untouched:

1. **Upgraded Optical Diamond Engine (`SandboxDiamondShader.js`)**:
   - Dynamic `refractiveIndex`-accurate Schlick/Fresnel `f0`, 5-tap continuous spectral dispersion (`R, Y, G, C, B`), pavilion TIR contrast boost, micro-scintillation HDR peak curve, Beer-Lambert absorption for colored gemstones/diamonds, plus `createGemEnvCubeMap` (`ENV_MAP_TYPE = 0`) so cube textures and mip/roughness behave physically.
   - **Expanded Gem Cut & Jewelry Design Generator (`SandboxJewelryDesigns.js`)**:
     - Parametric true-facet cuts (`Round`, `Oval`, `Emerald`, `Radiant`, `Pear`, `Marquise`, `Cushion`, `Princess`, `Asscher`, `Heart`) mounted on **6 architectural 3D ring designs** + loader support for all existing `.glb` studio models.
     - **24+ curated Diamond & Gemstone optical profiles** matching `catalog-manifest.json` (`D-IF Colorless`, `H/K/T Warm`, `Canary Yellow`, `Champagne`, `Cognac`, `Fancy Vivid Pink`, `Ice Blue`, `Royal Blue Diamond`, `Mint Green`, `Black Diamond`, `Kashmir Sapphire`, `Pigeon-Blood Ruby`, `Colombian Emerald`, `Paraiba Tourmaline`, `Alexandrite`, `Tanzanite`, `Morganite`, `Aquamarine`).
2. **True 3D Editorial Studio Stages & Lighting (`SandboxStages3D.js`)**:
   - **`HDRiGroundDome`** (from `AurumDeepModules.js` `createHDRiGroundDomeMaterial` with `worldRadius`, `tripodHeight`): 3D sky dome + real floor horizon.
   - **7 Interactive 3D Photo Stages** inspired directly by `ModelStage`, `WaveGroundPlugin`, and the reference moodboard:
     1. *Draped Warm Silk & Fluted Travertine Plinth* (matches warm beige linen/silk + fluted stone column in reference image #1/#5)
     2. *Walnut Wood & Emerald Velvet Cushion* (dark walnut grain + beveled emerald green velvet ring cushion + soft bokeh warmth — matches center reference photo)
     3. *Obsidian Suede Box Pedestal* (matte black velvet/suede bevelled ring box on warm plaster — matches bottom black-box photo)
     4. *Pure Daylight Packshot Cyclorama* (3D curved studio sweep + subtle radiant floor reflection — matches top-right solitaire & bottom-left packshot)
     5. *Architectural Sunlit Stone Arch* (warm sunlit shadow gobo cast across warm linen stone — matches warm sunlight editorial shots)
     6. *HDRi 3D Environment Room* (`HDRiGround` sphere/floor projection synced with studio HDRIs)
     7. *Wave Silk Ground* (`WaveGroundPlugin`-style procedural draped fabric folds)
   - **3D Studio Lighting Rig**: Directional Warm Sun/Key Light (shadow casting + soft `RandomizedDirectionalLight` jitter option), Cool Skylight Fill, Rim/Hair Highlight Light, and Jewelry Macro Sparkle Point/Area Accent Lights, with live 3D light gizmo / direction & temperature sliders.
   - **Subtle Projected Diamond Caustics**: Radial prismatic caustic shimmer on the 3D pedestal/cushion directly under the ring.
3. **Full Composited Post-Processing & Snapshot Studio (`SandboxEngine.jsx` + `SandboxStudio.jsx`)**:
   - Integrates `AurumSSBevelPass`, `AurumDepthOfFieldPass` (real click-to-focus / auto-center bokeh + aperture slider), `AurumSSGIPass`, `UnrealBloomPass` (tight HDR diamond star-glint threshold), `FilmicGrain` + `ACES` Filmic Tonemap, and **`AurumDeepModules` `AurumAnisotropyExtension` / `AurumThinFilmExtension`**.
   - **Editorial Snapshot Studio**: Framing guides (`1:1`, `4:5`, `16:9`), camera hero/macro/top/dramatic-3/4 presets, progressive multi-sample settle, crisp `1x`/`2x` PNG/JPEG snapshot capture with gallery strip right inside the sandbox so we can visually inspect every shot!
