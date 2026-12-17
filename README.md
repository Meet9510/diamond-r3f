# Aurum Studio 3D

**Real-Time WebGL Jewelry Showroom, Configurator & Embeddable 3D Viewer SDK** — *by Kakadiya Technologies*

Live 3D showcase and interactive jewelry configurator supporting Rhino `.3DM`, `.GLB`, `.GLTF`, `.OBJ`, and `.FBX` designs with calibrated diamond dispersion, isolated precious metals, interactive hotspots, and watermarked snapshot exports.

---

## Features & Capabilities

- **3-Stage Interactive 3D Showcase & Comparison**: Smooth camera orbit transitions across metal/gemstone finishes plus an interactive CAD-to-Render wipe comparison slider.
- **Physical Gemstone Dispersion**: Real-time refractive index (`IOR 2.417`), chromatic dispersion, internal bounces, and natural inclusion controls across White Diamond, Pink Diamond, Canary Yellow, Sapphire, Ruby, Emerald, and Black Diamond.
- **Isolated Alloy Editing**: Individual picking for solitaires, halos, prongs, and shanks without cross-category material bleed across 18K Yellow Gold, Rose Gold, White Gold, Platinum 950, and Black Rhodium.
- **Studio Lighting & Seamless Grounds**: Dual HDR environment rig for metal and diamond specular response, soft baked cyclorama shadows, and responsive `Low` / `Medium` / `Ultra` quality profiles for desktop, tablet, and mobile.
- **Embeddable Viewer SDK (`aurum-viewer-sdk`)**: Single-script drop-in 3D viewer for e-commerce product pages, custom storefronts, and standalone HTML sites.

---

## Developer Quickstart — Embeddable Viewer SDK

Include the compiled SDK package (`packages/aurum-viewer/dist/aurum-viewer.iife.js`) inside any HTML page and mount it into a container element:

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Aurum Viewer Demo</title>
  <style>
    html, body, #root { width: 100%; height: 100dvh; margin: 0; overflow: hidden; }
  </style>
</head>
<body>
  <div id="root"></div>

  <script src="https://aurumstudio.vercel.app/sdk/aurum-viewer.iife.js"></script>
  <script>
    const project = {
      modelUrl: "/models/solitaire_halo.glb",
      basePath: "/",
      metalPreset: "yellow-gold",
      gemPreset: "diamond-white",
      bgColor: "#FAF8F4"
    };

    const viewerOptions = {
      showCard: true,
      autoRotate: true,
      qualityTier: "auto"
    };

    const viewer = new aurumViewer.Viewer(
      document.getElementById("root"),
      project,
      viewerOptions
    );

    window.addEventListener("aurum-viewer-ready", (ev) => {
      console.log("Aurum Viewer ready:", ev.detail.viewer);
    });
  </script>
</body>
</html>
```

### Custom HTML Element `<aurum-viewer>`

```html
<aurum-viewer
  model-url="/models/solitaire_halo.glb"
  base-path="/"
  metal="rose-gold"
  gem="pink-diamond"
  bg-color="#FAF8F4"
  auto-rotate="true"
  style="width: 100%; height: 600px; display: block;">
</aurum-viewer>
```

### Platform & Model Helpers

```js
// Load a catalogue piece by ID
aurumViewer.loadModelById("solitaire_halo.glb", "/", document.getElementById("root"), {
  showCard: true,
  autoRotate: true
});

// Load a file path directly
aurumViewer.loadModelByName("ring.glb", "/", document.getElementById("root"));

// Initialize using query string parameters (?model=... or ?path=<base64>)
aurumViewer.setupAurumViewer({ basePath: "/" }, document.getElementById("root"));
```

### Viewer Instance API

| Method | Description |
| :--- | :--- |
| `viewer.render(project)` | Loads a new `modelUrl`, HDRI preset, or base configuration without recreating WebGL context. |
| `viewer.setMetal(presetIdOrHex)` | Updates alloy finish (`yellow-gold`, `rose-gold`, `platinum`, `white-gold`, `black-rhodium`, or hex). |
| `viewer.setGem(presetIdOrHex)` | Updates stone preset (`diamond-white`, `pink-diamond`, `canary-yellow`, `cobalt-sapphire`, `ruby`, `emerald`, or hex). |
| `viewer.setBackground(hexOrId)` | Changes stage backdrop color (`#FAF8F4`, `#FFFFFF`, `#141821`, or swatch ID). |
| `viewer.setCameraView(view)` | Animates smoothly to `'hero'`, `'top'`, `'profile'`, or `'macro'`. |
| `viewer.resetView(ms)` | Re-frames the active jewelry model smoothly. |
| `viewer.setAutoRotate(bool)` | Toggles 360° orbit turntable rotation. |
| `viewer.setQualityTier(tier)` | Selects `'auto'`, `'low'`, `'medium'`, or `'ultra'` rendering profile. |
| `viewer.takeSnapshot(filename)` | Captures and downloads a studio PNG snapshot with Aurum branding. |
| `viewer.dispose()` | Releases WebGL context, render targets, and DOM observers cleanly. |

### Events

- `aurum-viewer-ready` — Dispatched on `window` and the viewer instance once initialized (`ev.detail.viewer`).
- `aurum-scene-ready` — Dispatched once model geometry, materials, and lighting settle (`ev.detail.hierarchy`).
- `aurum-load-progress` — Emits loading progress (`ev.detail.progress`, `ev.detail.file`).
- `aurum-mesh-selected` — Emits picked stone or metal part metadata on viewport click.

---

## Local Development

```bash
# Install dependencies
npm install

# Start development server (http://localhost:5174)
npm run dev

# Build production application & viewer SDK bundle
npm run build
npm run build:sdk

# Preview built output locally
npm run preview
```
