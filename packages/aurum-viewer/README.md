# Aurum Viewer SDK (`aurum-viewer-sdk`)

Embeddable real-time WebGL jewelry viewer SDK by **Kakadiya Technologies**.

## Quick Start (Plain HTML)

```html
<div id="root" style="width: 100vw; height: 100vh;"></div>
<script src="https://aurumstudio.vercel.app/sdk/aurum-viewer.iife.js"></script>
<!-- Or download and host packages/aurum-viewer/dist/aurum-viewer.iife.js locally -->
<script>
  const project = {
    modelUrl: "./models/solitaire_halo.glb",
    basePath: "./"
  };

  const viewerOptions = {
    showCard: true,
    autoRotate: true,
    qualityTier: "auto"
  };

  const viewer = new aurumViewer.Viewer(document.getElementById("root"), project, viewerOptions);

  window.addEventListener("aurum-viewer-ready", (ev) => {
    const readyViewer = ev.detail.viewer;
    console.log("Aurum Viewer ready:", readyViewer);
  });
</script>
```

## Load Model Helpers (`loadModelById` / `loadModelByName` / `setupAurumViewer`)

```js
aurumViewer.loadModelById(
  "solitaire_halo.glb",
  "https://your-cdn.example.com/",
  document.getElementById("viewer-container"),
  {
    showCard: true,
    enableZoom: true
  }
);
```

## Custom Web Component `<aurum-viewer>`

```html
<aurum-viewer
  model-url="./models/solitaire_halo.glb"
  base-path="./"
  metal="yellow-gold"
  gem="diamond-white"
  bg-color="#FAF8F4"
  auto-rotate="true"
  style="width: 100%; height: 600px; display: block;">
</aurum-viewer>
```

## Core Viewer API

- `viewer.render(project)` — Switch models/HDRIs cleanly without re-creating WebGL context.
- `viewer.setMetal(presetIdOrHex)` — Switch alloy (e.g. `'yellow-gold'`, `'rose-gold'`, `'platinum'`, `'#DFA088'`).
- `viewer.setGem(presetIdOrHex)` — Switch gemstone dispersion & tint (e.g. `'diamond-white'`, `'pink-diamond'`, `'cobalt-sapphire'`, `'emerald'`).
- `viewer.setBackground(hexOrSwatchId)` — Switch solid studio backdrop color or preset ID (`'bg-white'`, `'#FAF8F4'`).
- `viewer.setCameraView('hero' | 'top' | 'profile' | 'macro')` & `viewer.resetView()`.
- `viewer.takeSnapshot(filename)` — Captures converged studio PNG with Aurum watermark seal baked in.
- `viewer.dispose()` — Releases GPU resources and listeners cleanly.
