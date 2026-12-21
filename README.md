# Aurum Studio 3D

**Real-Time WebGL2 Jewelry Showroom, Optical Diamond Renderer & Interactive Studio** — *by Kakadiya Technologies*

Self-contained pure Three.js (`three@0.169.0`) + React 18 jewelry visualization suite supporting `.GLB`, `.GLTF`, `.OBJ`, and `.FBX` models with physically based gemstone ray-bounced dispersion, internal inclusion refraction maps, isolated precious metal alloys, soft stochastic ground shadows, and studio snapshot exports.

---

## Key Capabilities

- **Interactive 3D Showroom & Editorial Studio (`index.html`)**: Smooth scroll-choreographed Landing Page showcase plus full-featured Atelier editor (`/?mode=editor`) with live material configurators and studio presets.
- **Physical Gemstone Dispersion & Inclusions (`DiamondShader.js` & `GemRefractionPass.js`)**: Multi-bounce internal raytracing with PCA-aligned normal capture cubemaps and 6-level mip-atlas refraction for Diamonds, Colored Diamonds, Sapphires, Emeralds, Rubies, and exotic gemstones.
- **Advanced Engine Modules (`AurumDeepModules.js`)**: Standalone Three.js extensions for brushed metal anisotropy, thin-film iridescence, clearcoat tinting, custom/noise/parallax bump mapping, HDRi ground dome projection, Depth of Field bokeh, SSBevel, SSGI, SSContactShadows, and CAD band weight/carat metrics.
- **3D Photostage & Realism Sandbox (`/sandbox.html`)**: Isolated experimental playground featuring 7 interactive 3D photography stages (Silk & Travertine, Emerald Velvet & Walnut, Obsidian Suede Box, Cyclorama Sweep, Sunlit Arch & Linen, HDRi 3D Dome, Sculpted Silk Wave), 10 faceted cuts, 6 parametric ring settings, 24 gemstone optical profiles, and 2x HD snapshot capture.

---

## Project Structure

```text
aurum-studio-3d/
├── index.html                   # Main Showroom & Studio UI entry
├── sandbox.html                 # 3D Photostages & Optical Realism Sandbox entry
├── package.json                 # React 18, Three.js 0.169, Vite 6
├── vite.config.js               # Multi-page Vite build & chunking
├── vercel.json                  # Static asset CORS & cache headers
├── docs/                        # Architecture & REA technical reports
├── public/
│   ├── hdri/                    # Studio HDR environment maps
│   ├── images/                  # Showcase renders, icons & watermarks
│   ├── inclusions/              # Gemstone inclusion grunge & normal textures
│   ├── libs/draco/              # Local Draco WASM/JS mesh decoder
│   ├── models/                  # Calibrated GLB jewelry models
│   ├── presets/environment/     # Metal & gem EXR/HDR lighting domes
│   ├── stages-3d/               # Dedicated directory for 3D GLB stage props
│   └── thumbs/                  # UI preset thumbnails
└── src/
    ├── main.jsx & App.jsx       # Main Studio application shell
    ├── engine/                  # Pure Three.js optical & post-processing engine
    ├── frontend/                # UI panels, presets, icons & responsive styles
    └── sandbox/                 # Isolated 3D Photostages & Sandbox Studio
```

---

## Development & Build

```bash
npm install
npm run dev       # Start Vite dev server (http://localhost:5180)
                  # Studio:  http://localhost:5180/?mode=editor
                  # Sandbox: http://localhost:5180/sandbox.html
npm run build     # Build production dist/ bundle
npm run preview   # Preview production dist/ bundle (port 4180)
```
