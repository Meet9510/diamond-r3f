/**
 * SandboxEngine.jsx — Isolated 3D Photorealistic Jewelry Studio Engine (Sandbox)
 *
 * Combines:
 *  - Upgraded 5-band spectral DiamondMaterial + dynamic Fresnel + cubemap env sampling
 *  - True 3D photography stages & pedestals (Silk Drape, Emerald Velvet & Walnut, Obsidian Box,
 *    Daylight Cyclorama, Sunlit Arch & Linen, HDRi 3D Dome, Wave Silk Stage)
 *  - Full 3D key sunlight (2048x2048 PCFSoftShadowMap), skylight fill, rim & crown sparkle rig
 *  - Optical Depth-of-Field bokeh pass (DepthTexture linear Z), HDR Bloom glints,
 *    ACES Filmic Tonemap, Filmic Grain & 2x Supersampled Editorial Snapshot capture.
 */
import React, { useEffect, useRef, forwardRef, useImperativeHandle } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';

import {
  SANDBOX_GEM_PALETTE,
  prepareSandboxDiamondGeometry,
  captureSandboxNormalsCubeMap,
  createSandboxGemCubeMap,
  createSandboxDiamondMaterial,
  syncSandboxDiamondUniforms,
  createDiamondCausticTexture,
} from './SandboxDiamondShader.js';
import {
  SANDBOX_METALS,
  buildProceduralRingDesign,
} from './SandboxJewelryDesigns.js';
import {
  SANDBOX_STAGES,
  SANDBOX_HDRI_LIST,
  buildSandboxStage3D,
} from './SandboxStages3D.js';
import { AurumAnisotropyExtension } from '../engine/AurumDeepModules.js';

export const SANDBOX_CAMERA_VIEWS = [
  { id: 'editorial-3q', name: 'Editorial 3/4', pos: [3.25, 3.05, 6.20], target: [0, 1.05, 0], fov: 28 },
  { id: 'hero-low', name: 'Hero Low Angle', pos: [1.15, 2.05, 6.35], target: [0, 1.02, 0], fov: 27 },
  { id: 'macro-crown', name: 'Macro Crown Fire', pos: [1.25, 3.15, 2.95], target: [0, 1.55, 0], fov: 25 },
  { id: 'top-facet', name: 'Top Cut Symmetry', pos: [0.05, 6.15, 0.90], target: [0, 1.15, 0], fov: 26 },
  { id: 'profile-side', name: 'Silhouette Profile', pos: [6.10, 2.35, 0.30], target: [0, 1.02, 0], fov: 27 },
];

const SceneBlitShader = {
  uniforms: {
    tScene: { value: null },
  },
  vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tScene; varying vec2 vUv; void main() { gl_FragColor = texture2D(tScene, vUv); }`,
};

const SandboxCinematicShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    uProjInv: { value: new THREE.Matrix4() },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uDofEnabled: { value: 1 },
    uFocusDist: { value: 4.9 },
    uFocusRange: { value: 1.45 },
    uBokehBlur: { value: 0.55 },
    uExposure: { value: 1.05 },
    uContrast: { value: 1.06 },
    uSaturation: { value: 1.04 },
    uGrainIntensity: { value: 0.018 },
    uVignettePower: { value: 0.22 },
    uTime: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform mat4 uProjInv;
    uniform vec2 uResolution;
    uniform int uDofEnabled;
    uniform float uFocusDist;
    uniform float uFocusRange;
    uniform float uBokehBlur;
    uniform float uExposure;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uGrainIntensity;
    uniform float uVignettePower;
    uniform float uTime;
    varying vec2 vUv;

    float getViewDist(vec2 uv) {
      float d = texture2D(tDepth, clamp(uv, vec2(0.001), vec2(0.999))).r;
      if (d > 0.9996) return 80.0;
      vec4 clip = vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
      vec4 vp = uProjInv * clip;
      return length(vp.xyz / max(abs(vp.w), 1e-5));
    }

    vec3 acesFilm(vec3 color) {
      const mat3 m1 = mat3(
        vec3(0.59719, 0.07600, 0.02840),
        vec3(0.35458, 0.90834, 0.13383),
        vec3(0.04823, 0.01566, 0.83777)
      );
      const mat3 m2 = mat3(
        vec3( 1.60475, -0.10208, -0.00327),
        vec3(-0.53108,  1.10813, -0.07276),
        vec3(-0.07367, -0.00605,  1.07602)
      );
      vec3 v = m1 * (color / 0.6);
      vec3 a = v * (v + 0.0245786) - 0.000090537;
      vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
      return clamp(m2 * (a / b), 0.0, 1.0);
    }

    vec3 toSRGB(vec3 c) {
      vec3 lo = c * 12.92;
      vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
      return mix(lo, hi, step(vec3(0.0031308), c));
    }

    void main() {
      vec4 centerCol = texture2D(tDiffuse, vUv);
      vec3 hdrCol = centerCol.rgb;

      if (uDofEnabled == 1 && uBokehBlur > 0.005) {
        float dist = getViewDist(vUv);
        float coc = clamp((abs(dist - uFocusDist) - uFocusRange * 0.45) / max(uFocusRange * 1.8, 0.2), 0.0, 1.0);
        if (coc > 0.02) {
          float blurPx = coc * uBokehBlur * 11.0;
          vec2 texel = 1.0 / max(uResolution, vec2(1.0));
          vec3 bokehSum = hdrCol;
          float wSum = 1.0;
          for (int i = 0; i < 12; i++) {
            float fi = float(i);
            float ang = fi * 2.3999632;
            float rad = sqrt((fi + 0.5) / 12.0) * blurPx;
            vec2 suv = clamp(vUv + vec2(cos(ang), sin(ang)) * rad * texel, vec2(0.002), vec2(0.998));
            float sDist = getViewDist(suv);
            float sCoc = clamp((abs(sDist - uFocusDist) - uFocusRange * 0.45) / max(uFocusRange * 1.8, 0.2), 0.0, 1.0);
            vec3 sCol = texture2D(tDiffuse, suv).rgb;
            float lumaBoost = 1.0 + dot(sCol, vec3(0.299, 0.587, 0.114)) * 0.45;
            float w = mix(0.25, 1.0, sCoc) * lumaBoost;
            bokehSum += sCol * w;
            wSum += w;
          }
          hdrCol = mix(hdrCol, bokehSum / max(wSum, 1e-4), smoothstep(0.02, 0.35, coc));
        }
      }

      vec3 col = acesFilm(hdrCol * uExposure);
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(lum), col, uSaturation);
      col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);

      if (uVignettePower > 0.001) {
        vec2 u = vUv * (1.0 - vUv);
        float vig = pow(clamp(u.x * u.y * 16.0, 0.0, 1.0), uVignettePower);
        col *= mix(0.68, 1.0, vig);
      }

      if (uGrainIntensity > 0.0005) {
        float x = (vUv.x + 4.0) * (vUv.y + 4.0) * (10.0 + fract(uTime) * 5.0);
        float g = (mod((mod(x, 13.0) + 1.0) * (mod(x, 123.0) + 1.0), 0.01) - 0.005) * uGrainIntensity * 3.5;
        col = clamp(col + g, 0.0, 1.0);
      }

      gl_FragColor = vec4(toSRGB(col), 1.0);
    }
  `,
};

function isGemMeshName(obj) {
  if (obj.userData?._aurumCategory === 'gem') return true;
  const n = `${obj.name || ''} ${obj.material?.name || ''}`.toLowerCase();
  return /(diamond|gem|stone|jewel|ruby|sapphire|emerald|brilliant|marquise|round|halo|pave|oval|pear|baguette)/.test(n);
}

const SandboxEngine = forwardRef(function SandboxEngine(props, ref) {
  const {
    designId = 'cathedral-solitaire',
    gemCutId = 'radiant',
    primaryGemId = 'd-if-royal',
    accentGemId = 'd-if-royal',
    metalId = 'platinum',
    stageId = 'silk-travertine',
    hdriId = 'studio-018',
    showProps = true,
    autoRotate = false,
    worldLockedGems = true,
    causticsEnabled = true,
    waveAnimate = true,
    ringOrientation = 'standing',
    opticalParams = {},
    lightParams = {},
    postParams = {},
    onStatusChange,
  } = props;

  const canvasRef = useRef(null);
  const stateRef = useRef({});
  const propsRef = useRef(props);
  propsRef.current = props;

  useImperativeHandle(ref, () => ({
    setCameraView(viewId) {
      const s = stateRef.current;
      const v = SANDBOX_CAMERA_VIEWS.find((x) => x.id === viewId) || SANDBOX_CAMERA_VIEWS[0];
      if (!s.camera || !s.controls) return;
      const supportY = s.activeSupportY || 0;
      const dy = supportY;
      s.camera.fov = v.fov;
      s.camera.updateProjectionMatrix();
      s.camera.position.set(v.pos[0], v.pos[1] + dy * 0.65, v.pos[2]);
      s.controls.target.set(v.target[0], v.target[1] + dy * 0.75, v.target[2]);
      s.controls.update();
      s.needsRender = true;
    },
    async captureSnapshot({ scale = 2, aspect = 'free', label = 'Aurum Snapshot' } = {}) {
      const s = stateRef.current;
      if (!s.renderer || !s.composer) return null;
      const canvas = canvasRef.current;
      const prevW = canvas.clientWidth || 1280;
      const prevH = canvas.clientHeight || 720;
      const prevDpr = s.renderer.getPixelRatio();

      try {
        const hiDpr = Math.min(scale, 2.5);
        const hrw = Math.max(1, Math.floor(prevW * hiDpr));
        const hrh = Math.max(1, Math.floor(prevH * hiDpr));
        s.renderer.setPixelRatio(hiDpr);
        s.sceneColorDepthRT.setSize(hrw, hrh);
        s.composer.setPixelRatio(hiDpr);
        s.composer.setSize(prevW, prevH);
        s.bloomPass.setSize(hrw, hrh);
        s.postPass.uniforms.uResolution.value.set(hrw, hrh);
        s.smaaPass.setSize(hrw, hrh);
        s.renderNow(true);
        const srcCanvas = s.renderer.domElement;

        // Crop to editorial aspect ratio cleanly on offscreen 2D canvas
        let cropW = srcCanvas.width;
        let cropH = srcCanvas.height;
        if (aspect === '1:1') {
          const m = Math.min(cropW, cropH);
          cropW = m; cropH = m;
        } else if (aspect === '4:5') {
          if (cropW / cropH > 0.8) cropW = Math.round(cropH * 0.8);
          else cropH = Math.round(cropW / 0.8);
        } else if (aspect === '16:9') {
          if (cropW / cropH > 16 / 9) cropW = Math.round(cropH * (16 / 9));
          else cropH = Math.round(cropW / (16 / 9));
        }

        const out = document.createElement('canvas');
        out.width = cropW;
        out.height = cropH;
        const ctx = out.getContext('2d');
        const sx = Math.round((srcCanvas.width - cropW) * 0.5);
        const sy = Math.round((srcCanvas.height - cropH) * 0.5);
        ctx.drawImage(srcCanvas, sx, sy, cropW, cropH, 0, 0, cropW, cropH);
        return {
          url: out.toDataURL('image/png'),
          width: cropW,
          height: cropH,
          label,
          timestamp: new Date().toLocaleTimeString(),
        };
      } finally {
        const prw = Math.max(1, Math.floor(prevW * prevDpr));
        const prh = Math.max(1, Math.floor(prevH * prevDpr));
        s.renderer.setPixelRatio(prevDpr);
        s.sceneColorDepthRT.setSize(prw, prh);
        s.composer.setPixelRatio(prevDpr);
        s.composer.setSize(prevW, prevH);
        s.bloomPass.setSize(prw, prh);
        s.postPass.uniforms.uResolution.value.set(prw, prh);
        s.smaaPass.setSize(prw, prh);
        s.renderNow(true);
      }
    },
  }));

  // 1. Initialize WebGL2 Renderer, Composer, Scene, Lights & HDRI Cache
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;

    const w = Math.max(1, canvas.clientWidth || 1000);
    const h = Math.max(1, canvas.clientHeight || 680);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#e9dfd2');
    scene.fog = new THREE.FogExp2('#e6dccf', 0.042);

    const camera = new THREE.PerspectiveCamera(28, w / h, 0.08, 160);
    camera.position.set(3.25, 3.68, 6.20);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.minDistance = 1.6;
    controls.maxDistance = 16.0;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.target.set(0, 1.68, 0);

    // Lighting Rig: 1. Key Sun (2048px soft shadows), 2. Sky Fill, 3. Rim Backlight, 4. Crown Sparkle Point
    const hemiLight = new THREE.HemisphereLight('#ffffff', '#94a3b8', 0.62);
    scene.add(hemiLight);

    const sunKeyLight = new THREE.DirectionalLight('#ffe9c6', 2.8);
    sunKeyLight.castShadow = true;
    sunKeyLight.shadow.mapSize.set(2048, 2048);
    sunKeyLight.shadow.camera.near = 0.5;
    sunKeyLight.shadow.camera.far = 28;
    const sc = 6.5;
    sunKeyLight.shadow.camera.left = -sc;
    sunKeyLight.shadow.camera.right = sc;
    sunKeyLight.shadow.camera.top = sc;
    sunKeyLight.shadow.camera.bottom = -sc;
    sunKeyLight.shadow.bias = -0.0004;
    sunKeyLight.shadow.normalBias = 0.02;
    scene.add(sunKeyLight);
    scene.add(sunKeyLight.target);

    const fillLight = new THREE.DirectionalLight('#dfe9f5', 0.85);
    fillLight.position.set(-5, 4.5, 4);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#fff8eb', 1.8);
    rimLight.position.set(-3.5, 4.2, -5.5);
    scene.add(rimLight);

    const sparkleLight = new THREE.PointLight('#ffffff', 2.4, 14, 1.6);
    sparkleLight.position.set(1.6, 3.6, 2.2);
    scene.add(sparkleLight);

    const stageGroup = new THREE.Group();
    stageGroup.name = 'SandboxStageGroup';
    scene.add(stageGroup);

    const jewelryGroup = new THREE.Group();
    jewelryGroup.name = 'SandboxJewelryGroup';
    scene.add(jewelryGroup);

    // Offscreen Scene+Depth target (isolated from composer ping-pong RTs to avoid WebGL feedback loops)
    const rw = Math.max(1, Math.floor(w * dpr));
    const rh = Math.max(1, Math.floor(h * dpr));
    const depthTex = new THREE.DepthTexture(rw, rh);
    depthTex.type = THREE.UnsignedIntType;
    const sceneColorDepthRT = new THREE.WebGLRenderTarget(rw, rh, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthTexture: depthTex,
    });

    const composerRT = new THREE.WebGLRenderTarget(rw, rh, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });
    const composer = new EffectComposer(renderer, composerRT);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);

    const blitPass = new ShaderPass(SceneBlitShader);
    blitPass.uniforms.tScene.value = sceneColorDepthRT.texture;
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(rw, rh), 0.24, 0.36, 1.72);
    const postPass = new ShaderPass(SandboxCinematicShader);
    postPass.uniforms.tDepth.value = depthTex;
    postPass.uniforms.uResolution.value.set(rw, rh);
    const smaaPass = new SMAAPass(rw, rh);

    composer.addPass(blitPass);
    composer.addPass(bloomPass);
    composer.addPass(postPass);
    composer.addPass(smaaPass);

    const rgbeLoader = new RGBELoader();
    const exrLoader = new EXRLoader();
    const gltfLoader = new GLTFLoader();
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('/libs/draco/');
    gltfLoader.setDRACOLoader(dracoLoader);

    const anisoExt = new AurumAnisotropyExtension({ enabled: true });
    const causticTex = createDiamondCausticTexture(256);

    const s = {
      renderer,
      pmrem,
      scene,
      camera,
      controls,
      composer,
      sceneColorDepthRT,
      composerRT,
      blitPass,
      bloomPass,
      postPass,
      smaaPass,
      depthTex,
      hemiLight,
      sunKeyLight,
      fillLight,
      rimLight,
      sparkleLight,
      stageGroup,
      jewelryGroup,
      rgbeLoader,
      exrLoader,
      gltfLoader,
      anisoExt,
      causticTex,
      hdrCache: new Map(),
      gemCubeCache: new Map(),
      pmremCache: new Map(),
      glbCache: new Map(),
      activeHdrPath: null,
      activeGemHdrPath: null,
      activeGemCubeTex: null,
      activeHdrTex: null,
      activeStageState: null,
      activeSupportY: 0.65,
      needsRender: true,
      clockTime: 0,
      renderNow(force = false) {
        if (disposed) return;
        const p = propsRef.current;
        controls.autoRotate = Boolean(p.autoRotate);
        controls.autoRotateSpeed = 1.4;
        controls.update();

        // Animate subtle WaveGround silk shimmer when enabled on wave-silk-stage
        if (s.activeStageState?.animatedWaveMesh && p.waveAnimate) {
          const mesh = s.activeStageState.animatedWaveMesh;
          const pos = mesh.geometry.attributes.position;
          const base = mesh.userData._basePositions;
          if (base) {
            const t = s.clockTime * 1.1;
            for (let i = 0; i < pos.count; i++) {
              const bx = base[i * 3], by = base[i * 3 + 1], bz = base[i * 3 + 2];
              const d = Math.sqrt(bx * bx + bz * bz);
              const mask = THREE.MathUtils.smoothstep(d, 1.8, 5.0);
              pos.setY(i, by + Math.sin(bx * 0.8 + t) * Math.cos(bz * 0.7 - t * 0.6) * 0.055 * mask);
            }
            pos.needsUpdate = true;
            mesh.geometry.computeVertexNormals();
          }
        }

        // Update cinematic optical DoF focus distance dynamically from camera->ring distance
        const focusVec = controls.target;
        const camDist = camera.position.distanceTo(focusVec);
        postPass.uniforms.uProjInv.value.copy(camera.projectionMatrixInverse);
        postPass.uniforms.uFocusDist.value = camDist;
        postPass.uniforms.uTime.value = s.clockTime;

        // Sync diamond shader uniforms every draw
        const gemEnv = s.activeGemCubeTex || s.activeHdrTex || null;
        const fixedDir = !p.worldLockedGems;
        jewelryGroup.traverse((o) => {
          if (o.isMesh && o.material?.isDiamondMaterial) {
            syncSandboxDiamondUniforms(o.material, o, gemEnv, Number(p.lightParams?.envRotation ?? 0), fixedDir);
          }
        });

        const prevRT = renderer.getRenderTarget();
        renderer.setRenderTarget(sceneColorDepthRT);
        renderer.clear();
        renderer.render(scene, camera);
        renderer.setRenderTarget(prevRT);

        composer.render(0.016);
      },
    };
    stateRef.current = s;

    const ro = new ResizeObserver(() => {
      if (disposed || !canvas) return;
      const cw = Math.max(1, canvas.clientWidth);
      const ch = Math.max(1, canvas.clientHeight);
      const curDpr = Math.min(window.devicePixelRatio || 1, 2);
      const nrw = Math.max(1, Math.floor(cw * curDpr));
      const nrh = Math.max(1, Math.floor(ch * curDpr));
      camera.aspect = cw / ch;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(curDpr);
      renderer.setSize(cw, ch, false);
      sceneColorDepthRT.setSize(nrw, nrh);
      composer.setPixelRatio(curDpr);
      composer.setSize(cw, ch);
      bloomPass.setSize(nrw, nrh);
      postPass.uniforms.uResolution.value.set(nrw, nrh);
      smaaPass.setSize(nrw, nrh);
      s.needsRender = true;
    });
    ro.observe(canvas);

    controls.addEventListener('change', () => { s.needsRender = true; });

    let rafId = 0;
    let last = performance.now();
    const tick = (now) => {
      if (disposed) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      s.clockTime += dt;
      if (s.needsRender || controls.autoRotate || (s.activeStageState?.animatedWaveMesh && propsRef.current.waveAnimate)) {
        s.needsRender = false;
        s.renderNow(false);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.dispose();
      causticTex.dispose();
      dracoLoader.dispose();
      sceneColorDepthRT.dispose();
      composerRT.dispose();
      depthTex.dispose();
      composer.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, []);

  // 2. Load HDRI Scene & Gem Environment Maps
  useEffect(() => {
    const s = stateRef.current;
    if (!s.renderer) return;
    let cancelled = false;
    const hSpec = SANDBOX_HDRI_LIST.find((h) => h.id === hdriId) || SANDBOX_HDRI_LIST[0];

    const loadTex = (url) => {
      if (s.hdrCache.has(url)) return Promise.resolve(s.hdrCache.get(url));
      const loader = url.toLowerCase().endsWith('.exr') ? s.exrLoader : s.rgbeLoader;
      return new Promise((res, rej) => {
        loader.load(url, (tex) => {
          tex.mapping = THREE.EquirectangularReflectionMapping;
          s.hdrCache.set(url, tex);
          res(tex);
        }, undefined, rej);
      });
    };

    Promise.all([loadTex(hSpec.path), loadTex(hSpec.gemPath)])
      .then(([sceneTex, gemTex]) => {
        if (cancelled) return;
        let pmremTex = s.pmremCache.get(hSpec.path);
        if (!pmremTex) {
          pmremTex = s.pmrem.fromEquirectangular(sceneTex).texture;
          s.pmremCache.set(hSpec.path, pmremTex);
        }
        s.scene.environment = pmremTex;
        s.activeHdrTex = sceneTex;

        let gemCube = s.gemCubeCache.get(hSpec.gemPath);
        if (!gemCube) {
          const rt = createSandboxGemCubeMap(s.renderer, gemTex, 512);
          gemCube = rt?.texture || gemTex;
          s.gemCubeCache.set(hSpec.gemPath, gemCube);
        }
        s.activeGemCubeTex = gemCube;

        if (s.activeStageState?.hdriDomeMesh?.material?.uniforms?.envMap) {
          s.activeStageState.hdriDomeMesh.material.uniforms.envMap.value = sceneTex;
        }
        s.needsRender = true;
      })
      .catch((err) => console.warn('[Sandbox] HDRI load warning:', err));

    return () => { cancelled = true; };
  }, [hdriId]);

  // 3. Rebuild 3D Stage & Update Lights / Fog / Caustics / Post
  useEffect(() => {
    const s = stateRef.current;
    if (!s.stageGroup) return;
    const st = buildSandboxStage3D(s.stageGroup, stageId, {
      showProps,
      hdrTex: s.activeHdrTex,
      causticTex: causticsEnabled ? s.causticTex : null,
    });
    s.activeStageState = st;
    s.activeSupportY = st.supportY;

    const spec = st.stageSpec;
    s.scene.background = new THREE.Color(spec.bgHex);
    s.scene.fog = spec.fogDensity > 0 ? new THREE.FogExp2(spec.fogHex, spec.fogDensity) : null;

    // Position Jewelry flush atop active stage supportY and preserve camera offset cleanly
    const prevY = s.activeSupportY ?? 0.63;
    const dy = st.supportY - prevY;
    if (s.jewelryGroup.children.length > 0) {
      s.jewelryGroup.position.y = st.supportY;
      s.jewelryGroup.updateMatrixWorld(true);
    }
    s.camera.position.y += dy * 0.75;
    s.controls.target.set(0, st.supportY + 1.05, 0);
    s.controls.update();
    s.needsRender = true;
  }, [stageId, showProps, causticsEnabled]);

  // 4. Rebuild Jewelry Design / Cut / Metal / Gem Materials
  useEffect(() => {
    const s = stateRef.current;
    if (!s.jewelryGroup || !s.renderer) return;
    let cancelled = false;

    const metalSpec = SANDBOX_METALS.find((m) => m.id === metalId) || SANDBOX_METALS[0];
    const primGem = SANDBOX_GEM_PALETTE.find((g) => g.id === primaryGemId) || SANDBOX_GEM_PALETTE[0];
    const secGem = SANDBOX_GEM_PALETTE.find((g) => g.id === accentGemId) || primGem;
    const opt = opticalParams || {};

    const makeMetalMat = () => {
      const m = new THREE.MeshPhysicalMaterial({
        name: metalSpec.name,
        color: new THREE.Color(metalSpec.color),
        metalness: metalSpec.metalness,
        roughness: metalSpec.roughness,
        clearcoat: metalSpec.clearcoat,
        clearcoatRoughness: 0.06,
        envMapIntensity: metalSpec.envInt ?? 1.3,
      });
      if (metalSpec.aniso) {
        s.anisoExt.enableOnMaterial(m, { factor: metalSpec.anisoFactor ?? 0.55, noise: 0.18 });
      }
      return m;
    };

    const mergeGem = (base) => ({
      ...base,
      ior: opt.iorOverride ?? base.ior,
      dispersion: opt.dispersion !== undefined ? Number(opt.dispersion) : base.dispersion,
      absorption: opt.absorption !== undefined ? Number(opt.absorption) : base.absorption,
      fireBoost: opt.fireBoost !== undefined ? Number(opt.fireBoost) : base.fireBoost,
      contrastBias: opt.contrastBias !== undefined ? Number(opt.contrastBias) : base.contrastBias,
      envMapIntensity: opt.gemIntensity !== undefined ? Number(opt.gemIntensity) : 1.55,
      rayBounces: 7,
    });

    const assignMaterialsAndCenter = (rootObj) => {
      rootObj.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(rootObj);
      if (!box.isEmpty()) {
        const size = box.getSize(new THREE.Vector3());
        const maxD = Math.max(size.x, size.y, size.z, 1e-4);
        if (maxD > 3.2 || maxD < 1.2) {
          rootObj.scale.multiplyScalar(2.1 / maxD);
          rootObj.updateMatrixWorld(true);
        }
        const b2 = new THREE.Box3().setFromObject(rootObj);
        const c = b2.getCenter(new THREE.Vector3());
        rootObj.position.set(-c.x, -b2.min.y, -c.z);
        rootObj.updateMatrixWorld(true);
      }

      if (ringOrientation === 'tilted') {
        rootObj.rotation.set(0.28, 0.35, -0.32);
        rootObj.updateMatrixWorld(true);
        const b3 = new THREE.Box3().setFromObject(rootObj);
        rootObj.position.y -= b3.min.y;
      }

      const gemEnv = s.activeGemCubeTex || s.activeHdrTex || null;
      const metalM = makeMetalMat();

      // Measure max gem bounding radius so center stone vs halo/pave accents separate cleanly on GLBs
      let maxGemRadius = 0;
      const gemMeshes = [];
      rootObj.traverse((obj) => {
        if (!obj.isMesh || !isGemMeshName(obj)) return;
        obj.geometry.computeBoundingSphere?.();
        const wr = (obj.geometry.boundingSphere?.radius || 0.1) * Math.max(obj.scale.x, obj.scale.y, obj.scale.z);
        if (wr > maxGemRadius) maxGemRadius = wr;
        gemMeshes.push({ obj, wr });
      });

      rootObj.traverse((obj) => {
        if (!obj.isMesh) return;
        if (isGemMeshName(obj)) {
          const entry = gemMeshes.find((g) => g.obj === obj);
          const isExplicitAccent = obj.userData?._aurumRole === 'accent' || /pave|halo|accent|side/.test((obj.name || '').toLowerCase());
          const isExplicitHero = obj.userData?._aurumRole === 'hero';
          const isHero = isExplicitHero || (!isExplicitAccent && (entry ? entry.wr >= maxGemRadius * 0.68 : true));
          const cfg = mergeGem(isHero ? primGem : secGem);
          const prep = prepareSandboxDiamondGeometry(obj.geometry);
          const cube = captureSandboxNormalsCubeMap(s.renderer, obj.geometry, prep, 512);
          obj.material = createSandboxDiamondMaterial(cfg, gemEnv, cube, prep);
          obj.castShadow = true;
        } else {
          if (metalSpec.aniso && obj.geometry?.index && obj.geometry.attributes?.uv) {
            obj.geometry.computeTangents?.();
          }
          obj.material = metalM;
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });

      while (s.jewelryGroup.children.length > 0) {
        const ch = s.jewelryGroup.children[0];
        s.jewelryGroup.remove(ch);
        if (!ch.userData?._isCachedGlb) {
          ch.traverse?.((o) => {
            o.geometry?.userData?._sbNormalsCaptureMap?.dispose?.();
            o.geometry?.dispose?.();
            if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m?.dispose?.());
          });
        }
      }
      s.jewelryGroup.add(rootObj);
      s.jewelryGroup.position.y = s.activeSupportY || 0;
      s.jewelryGroup.updateMatrixWorld(true);
      s.needsRender = true;
      propsRef.current.onStatusChange?.({ loading: false, design: designId });
    };

    if (designId.startsWith('glb-')) {
      const urlMap = {
        'glb-solitaire-halo': '/models/solitaire_halo.glb',
        'glb-marquise': '/models/marquise_cluster.glb',
        'glb-dragonfly': '/models/ring.glb',
        'glb-cathedral': '/models/01_clean.glb',
      };
      const url = urlMap[designId] || '/models/solitaire_halo.glb';
      if (s.glbCache.has(url)) {
        const cached = s.glbCache.get(url);
        cached.userData._isCachedGlb = true;
        assignMaterialsAndCenter(cached);
        return;
      }
      propsRef.current.onStatusChange?.({ loading: true, design: designId });
      s.gltfLoader.load(
        url,
        (gltf) => {
          if (cancelled) return;
          gltf.scene.userData._isCachedGlb = true;
          s.glbCache.set(url, gltf.scene);
          assignMaterialsAndCenter(gltf.scene);
        },
        undefined,
        () => {
          if (!cancelled) {
            const fallback = buildProceduralRingDesign('cathedral-solitaire', gemCutId, makeMetalMat, () => new THREE.MeshBasicMaterial());
            assignMaterialsAndCenter(fallback);
          }
        }
      );
    } else {
      const ring = buildProceduralRingDesign(
        designId,
        gemCutId,
        makeMetalMat,
        () => new THREE.MeshBasicMaterial(),
        () => new THREE.MeshBasicMaterial()
      );
      assignMaterialsAndCenter(ring);
    }

    return () => { cancelled = true; };
  }, [designId, gemCutId, primaryGemId, accentGemId, metalId, ringOrientation, opticalParams]);

  // 5. Sync Live Lighting & Post-Processing Parameters (DoF, Bloom, Exposure, Sun Rig)
  useEffect(() => {
    const s = stateRef.current;
    if (!s.sunKeyLight || !s.postPass) return;

    const stSpec = SANDBOX_STAGES.find((x) => x.id === stageId) || SANDBOX_STAGES[0];
    const az = ((lightParams?.sunAzimuth ?? stSpec.sunAzimuth) * Math.PI) / 180;
    const el = ((lightParams?.sunElevation ?? stSpec.sunElevation) * Math.PI) / 180;
    const r = 9.0;
    s.sunKeyLight.position.set(
      Math.cos(el) * Math.sin(az) * r,
      Math.sin(el) * r + (s.activeSupportY || 0),
      Math.cos(el) * Math.cos(az) * r
    );
    s.sunKeyLight.target.position.set(0, s.activeSupportY || 0, 0);
    s.sunKeyLight.color.set(lightParams?.sunColor || stSpec.sunColor);
    s.sunKeyLight.intensity = Number(lightParams?.sunIntensity ?? stSpec.sunIntensity);

    s.fillLight.color.set(stSpec.fillColor);
    s.fillLight.intensity = Number(lightParams?.fillIntensity ?? stSpec.fillIntensity);
    s.rimLight.intensity = Number(lightParams?.rimIntensity ?? stSpec.rimIntensity);
    s.sparkleLight.intensity = Number(lightParams?.sparkleIntensity ?? 2.4);

    if (s.activeStageState?.causticMesh) {
      const primGem = SANDBOX_GEM_PALETTE.find((g) => g.id === primaryGemId);
      const tintCol = new THREE.Color(primGem?.color || '#ffffff').lerp(new THREE.Color('#ffffff'), 0.45);
      s.activeStageState.causticMesh.material.color.copy(tintCol);
      s.activeStageState.causticMesh.position.set(
        -Math.sin(az) * 0.42,
        (s.activeSupportY || 0) + 0.004,
        -Math.cos(az) * 0.42
      );
    }

    // Bloom & Cinematic DoF / Grain / Exposure
    s.bloomPass.enabled = postParams?.bloomEnabled !== false;
    s.bloomPass.strength = Number(postParams?.bloomStrength ?? 0.24);
    s.bloomPass.threshold = Number(postParams?.bloomThreshold ?? 1.72);
    s.bloomPass.radius = Number(postParams?.bloomRadius ?? 0.36);

    const u = s.postPass.uniforms;
    u.uDofEnabled.value = postParams?.dofEnabled !== false ? 1 : 0;
    u.uBokehBlur.value = Number(postParams?.bokehBlur ?? 0.55);
    u.uFocusRange.value = Number(postParams?.focusRange ?? 1.45);
    u.uExposure.value = Number(postParams?.exposure ?? 1.06);
    u.uContrast.value = Number(postParams?.contrast ?? 1.06);
    u.uSaturation.value = Number(postParams?.saturation ?? 1.04);
    u.uGrainIntensity.value = Number(postParams?.grain ?? 0.016);
    u.uVignettePower.value = Number(postParams?.vignette ?? 0.20);

    s.needsRender = true;
  }, [stageId, lightParams, postParams, primaryGemId]);

  return <canvas ref={canvasRef} className="sb-canvas" />;
});

export default SandboxEngine;
