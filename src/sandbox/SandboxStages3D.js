/**
 * SandboxStages3D.js — True 3D Luxury Photography Stages, Pedestals, Props & Lighting Rigs
 *
 * Replaces flat 2D backdrop wallpapers with genuine 3D studio scenes inspired by
 * WebGi ModelStagePlugin / WaveGroundPlugin / HDRiGroundPlugin and luxury editorial
 * jewelry photography (warm silk drape, emerald velvet & walnut wood, obsidian suede box,
 * sunlit plaster arch, studio cyclorama sweep, and 3D HDRi ground dome projection).
 */
import * as THREE from 'three';
import { createHDRiGroundDomeMaterial } from '../engine/AurumDeepModules.js';

export const SANDBOX_HDRI_LIST = [
  { id: 'studio-018', name: 'Warm Editorial Sun 18', path: '/hdri/studio018.hdr', gemPath: '/presets/environment/env_gem_002.exr', warmth: '#fff5e4' },
  { id: 'metal-001', name: 'Playground Crisp 001', path: '/presets/environment/env_metal_001.exr', gemPath: '/presets/environment/env_gem_002.exr', warmth: '#ffffff' },
  { id: 'studio-017', name: 'High-Contrast Atelier 17', path: '/hdri/studio017.hdr', gemPath: '/presets/environment/env-gem-2.hdr', warmth: '#f8fafc' },
  { id: 'metal-gem-1', name: 'Studio Classic Dome', path: '/presets/environment/env-metal-gem-1.hdr', gemPath: '/presets/environment/env_gem_007_a.exr', warmth: '#f1f5f9' },
  { id: 'studio-024', name: 'Gallery Soft Strip 24', path: '/hdri/studio024.hdr', gemPath: '/presets/environment/env-gem-1.hdr', warmth: '#fef3c7' },
  { id: 'studio-020', name: 'Smooth Light Tent 20', path: '/hdri/studio020.hdr', gemPath: '/presets/environment/env_gem_006.exr', warmth: '#ffffff' },
];

export const SANDBOX_STAGES = [
  {
    id: 'silk-travertine',
    name: 'Silk Drape & Travertine Plinth',
    badge: 'Editorial 3D',
    bgHex: '#e9dfd2',
    fogHex: '#e6dccf',
    fogDensity: 0.042,
    hdriId: 'studio-018',
    sunColor: '#ffe9c6',
    sunIntensity: 2.8,
    sunAzimuth: 38,
    sunElevation: 42,
    fillColor: '#dfe9f5',
    fillIntensity: 0.85,
    rimIntensity: 1.8,
    causticTint: '#fff5e0',
    thumbGradient: 'linear-gradient(135deg,#efe5d8 0%,#cbb9a1 55%,#9b8468 100%)',
    desc: 'Fluted cream travertine column resting on pleated warm silk fabric with sunlit soft shadows.',
  },
  {
    id: 'walnut-emerald-velvet',
    name: 'Walnut & Emerald Velvet',
    badge: 'Moody Luxury',
    bgHex: '#15100c',
    fogHex: '#16110c',
    fogDensity: 0.055,
    hdriId: 'studio-017',
    sunColor: '#ffdcb0',
    sunIntensity: 3.1,
    sunAzimuth: -44,
    sunElevation: 36,
    fillColor: '#9fb8ad',
    fillIntensity: 0.65,
    rimIntensity: 2.1,
    causticTint: '#a7f3d0',
    thumbGradient: 'linear-gradient(135deg,#0f3d2e 0%,#2b1d12 58%,#593a1e 100%)',
    desc: 'Deep emerald velvet ring cushion set atop rich walnut wood with warm amber studio bokeh.',
  },
  {
    id: 'obsidian-suede-box',
    name: 'Obsidian Suede Box',
    badge: 'Boutique Box',
    bgHex: '#ebe1d7',
    fogHex: '#e8ddd2',
    fogDensity: 0.045,
    hdriId: 'studio-018',
    sunColor: '#fff1d9',
    sunIntensity: 2.9,
    sunAzimuth: 52,
    sunElevation: 38,
    fillColor: '#e2e8f0',
    fillIntensity: 0.8,
    rimIntensity: 1.9,
    causticTint: '#f8fafc',
    thumbGradient: 'linear-gradient(135deg,#f3e9df 0%,#d7c5b2 48%,#18181b 100%)',
    desc: 'Matte charcoal velvet boutique box pedestal on warm limestone bathed in golden key light.',
  },
  {
    id: 'cyclorama-packshot',
    name: 'Daylight Cyclorama Sweep',
    badge: 'E-Com Crisp',
    bgHex: '#f6f7f9',
    fogHex: '#f6f7f9',
    fogDensity: 0.024,
    hdriId: 'metal-001',
    sunColor: '#ffffff',
    sunIntensity: 2.3,
    sunAzimuth: 28,
    sunElevation: 56,
    fillColor: '#eef4ff',
    fillIntensity: 1.15,
    rimIntensity: 1.5,
    causticTint: '#e0f2fe',
    thumbGradient: 'linear-gradient(180deg,#ffffff 0%,#e5e7eb 65%,#d1d5db 100%)',
    desc: 'True 3D curved L-sweep photography studio with clean contact shadow and crystalline floor bounce.',
  },
  {
    id: 'sunlit-arch-linen',
    name: 'Sunlit Arch & Belgian Linen',
    badge: 'Golden Hour',
    bgHex: '#dfd3c3',
    fogHex: '#dccfbc',
    fogDensity: 0.048,
    hdriId: 'studio-024',
    sunColor: '#ffe0a8',
    sunIntensity: 3.3,
    sunAzimuth: -56,
    sunElevation: 32,
    fillColor: '#d9e3f0',
    fillIntensity: 0.78,
    rimIntensity: 1.9,
    causticTint: '#fef3c7',
    thumbGradient: 'linear-gradient(135deg,#f5ead9 0%,#d3be9f 55%,#7c6548 100%)',
    desc: 'Architectural plaster arch casting directional window light across woven linen and ceramic plinth.',
  },
  {
    id: 'hdri-3d-dome',
    name: 'HDRi 3D Room Dome',
    badge: '360 HDRI',
    bgHex: '#d4d8df',
    fogHex: '#d4d8df',
    fogDensity: 0.0,
    hdriId: 'metal-gem-1',
    sunColor: '#ffffff',
    sunIntensity: 2.2,
    sunAzimuth: 35,
    sunElevation: 48,
    fillColor: '#e2e8f0',
    fillIntensity: 0.75,
    rimIntensity: 1.6,
    causticTint: '#e0f2fe',
    thumbGradient: 'radial-gradient(circle at 35% 30%,#ffffff 0%,#94a3b8 55%,#1e293b 100%)',
    desc: 'WebGi HDRiGround hemisphere-to-floor dome projection immersing the piece inside the active HDRI.',
  },
  {
    id: 'wave-silk-stage',
    name: 'Sculpted Silk Wave Stage',
    badge: 'WaveGround',
    bgHex: '#18141c',
    fogHex: '#18141c',
    fogDensity: 0.052,
    hdriId: 'studio-017',
    sunColor: '#ffe6cb',
    sunIntensity: 2.75,
    sunAzimuth: 44,
    sunElevation: 38,
    fillColor: '#c7d2fe',
    fillIntensity: 0.72,
    rimIntensity: 2.2,
    causticTint: '#fde68a',
    thumbGradient: 'linear-gradient(135deg,#3b2c44 0%,#1f1924 55%,#b79458 100%)',
    desc: 'Animated multi-octave sculpted champagne-plum silk folds inspired by WaveGroundPlugin with bokeh pearls.',
  },
];

// Procedural textures cache
function makeCanvasTex(size, drawFn, repeatX = 1, repeatY = 1, srgb = true) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  drawFn(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

function getTravertineTexture() {
  return makeCanvasTex(512, (ctx, s) => {
    ctx.fillStyle = '#e8dfd1';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 2) {
      const band = Math.sin(y * 0.06) * 8 + Math.sin(y * 0.21) * 4;
      const v = Math.round(228 + band);
      ctx.fillStyle = `rgb(${v},${v - 9},${v - 22})`;
      ctx.fillRect(0, y, s, 2);
    }
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(130,110,88,0.14)' : 'rgba(255,250,242,0.18)';
      ctx.fillRect(Math.random() * s, Math.random() * s, 3 + Math.random() * 22, 1 + Math.random() * 2.5);
    }
  }, 2, 2, true);
}

function getWalnutTexture() {
  return makeCanvasTex(512, (ctx, s) => {
    ctx.fillStyle = '#362113';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y++) {
      const grain = Math.sin(y * 0.09 + Math.sin(y * 0.025) * 4.5) * 14 + Math.sin(y * 0.37) * 5;
      const r = Math.max(18, Math.min(95, Math.round(56 + grain)));
      const g = Math.max(10, Math.min(62, Math.round(33 + grain * 0.65)));
      const b = Math.max(6, Math.min(42, Math.round(19 + grain * 0.42)));
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(0, y, s, 1);
    }
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = 'rgba(20,10,4,0.16)';
      ctx.fillRect(Math.random() * s, Math.random() * s, 18 + Math.random() * 65, 1.2);
    }
  }, 2, 2, true);
}

function getLinenBumpTexture() {
  return makeCanvasTex(256, (ctx, s) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? '#9c9c9c' : '#686868';
      ctx.fillRect(0, y, s, 1.5);
    }
    for (let x = 0; x < s; x += 3) {
      ctx.fillStyle = x % 6 === 0 ? 'rgba(180,180,180,0.45)' : 'rgba(65,65,65,0.45)';
      ctx.fillRect(x, 0, 1.5, s);
    }
  }, 10, 10, false);
}

function getVelvetTexture(baseRgb = [10, 56, 40]) {
  return makeCanvasTex(256, (ctx, s) => {
    const img = ctx.createImageData(s, s);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (Math.random() - 0.5) * 26;
      img.data[i] = Math.max(0, Math.min(255, baseRgb[0] + n * 0.6));
      img.data[i + 1] = Math.max(0, Math.min(255, baseRgb[1] + n));
      img.data[i + 2] = Math.max(0, Math.min(255, baseRgb[2] + n * 0.7));
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }, 6, 6, true);
}

function createSculptedClothGeometry(width = 24, depth = 24, segs = 72, amp = 0.28, freq = 0.62) {
  const geo = new THREE.PlaneGeometry(width, depth, segs, segs);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const dist = Math.sqrt(x * x + z * z);
    // Keep center support flat for plinth contact, let outer fabric ripple dramatically
    const mask = THREE.MathUtils.smoothstep(dist, 1.4, 5.2);
    const fold1 = Math.sin(x * freq + z * freq * 0.45) * amp;
    const fold2 = Math.cos(z * freq * 0.85 - x * freq * 0.35) * amp * 0.65;
    const liftBack = z < -3.0 ? Math.pow((-z - 3.0) * 0.14, 1.55) * 2.1 : 0;
    pos.setY(i, (fold1 + fold2) * mask + liftBack);
  }
  geo.computeVertexNormals();
  return geo;
}

function createFlutedCylinderGeometry(radiusTop = 1.65, radiusBot = 1.72, height = 0.85, flutes = 36) {
  const radialSegs = flutes * 3;
  const geo = new THREE.CylinderGeometry(radiusTop, radiusBot, height, radialSegs, 4, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const r = Math.sqrt(x * x + z * z);
    if (r > radiusTop * 0.82 && Math.abs(y) < height * 0.47) {
      const a = Math.atan2(z, x);
      const flute = Math.cos(a * flutes) * 0.045;
      const scale = (r + flute) / r;
      pos.setX(i, x * scale);
      pos.setZ(i, z * scale);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the requested 3D photography stage inside `stageGroup` and returns:
 * { supportY, animatedWaveMesh?, hdriDomeMesh?, causticMesh?, cleanup() }
 */
export function buildSandboxStage3D(stageGroup, stageId, opts = {}) {
  while (stageGroup.children.length > 0) {
    const ch = stageGroup.children[0];
    stageGroup.remove(ch);
    ch.traverse?.((o) => {
      o.geometry?.dispose?.();
      if (o.material) {
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m?.dispose?.());
      }
    });
  }

  const stageSpec = SANDBOX_STAGES.find((s) => s.id === stageId) || SANDBOX_STAGES[0];
  const showProps = opts.showProps !== false;
  let supportY = 0;
  let animatedWaveMesh = null;
  let hdriDomeMesh = null;
  const bumpTex = getLinenBumpTexture();

  if (stageId === 'silk-travertine') {
    const silkMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#e6d9c9'),
      roughness: 0.78,
      metalness: 0.0,
      sheen: 0.85,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color('#fff7eb'),
      bumpMap: bumpTex,
      bumpScale: 0.008,
    });
    const cloth = new THREE.Mesh(createSculptedClothGeometry(28, 28, 72, 0.34, 0.58), silkMat);
    cloth.receiveShadow = true;
    stageGroup.add(cloth);

    if (showProps) {
      const travTex = getTravertineTexture();
      const plinthMat = new THREE.MeshStandardMaterial({
        map: travTex,
        color: '#f2eadf',
        roughness: 0.72,
        metalness: 0.02,
        bumpMap: bumpTex,
        bumpScale: 0.015,
      });
      const plinthH = 0.65;
      const plinth = new THREE.Mesh(createFlutedCylinderGeometry(1.78, 1.84, plinthH, 40), plinthMat);
      plinth.position.y = plinthH * 0.5 - 0.02;
      plinth.castShadow = true; plinth.receiveShadow = true;
      stageGroup.add(plinth);
      supportY = plinthH - 0.02;

      // Secondary travertine prop slab & warm ceramic sphere in background for DoF depth
      const backBlock = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.45, 48), plinthMat);
      backBlock.position.set(3.4, 0.22, -3.9);
      backBlock.castShadow = true; backBlock.receiveShadow = true;
      stageGroup.add(backBlock);

      const pearlOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.92, 32, 24),
        new THREE.MeshPhysicalMaterial({ color: '#d9cbb9', roughness: 0.55, clearcoat: 0.15 })
      );
      pearlOrb.position.set(-3.4, 0.85, -4.6);
      pearlOrb.castShadow = true; pearlOrb.receiveShadow = true;
      stageGroup.add(pearlOrb);
    }
  } else if (stageId === 'walnut-emerald-velvet') {
    const walnutTex = getWalnutTexture();
    const tableMat = new THREE.MeshPhysicalMaterial({
      map: walnutTex,
      roughness: 0.36,
      metalness: 0.02,
      clearcoat: 0.35,
      clearcoatRoughness: 0.28,
      bumpMap: walnutTex,
      bumpScale: 0.012,
    });
    const table = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), tableMat);
    table.rotation.x = -Math.PI / 2;
    table.receiveShadow = true;
    stageGroup.add(table);

    if (showProps) {
      const velvetTex = getVelvetTexture([9, 52, 37]);
      // Deep tufted emerald velvet cushion + antique brass tray trim
      const velvetMat = new THREE.MeshPhysicalMaterial({
        map: velvetTex,
        color: new THREE.Color('#ffffff'),
        roughness: 0.96,
        metalness: 0.0,
        sheen: 1.0,
        sheenRoughness: 0.62,
        sheenColor: new THREE.Color('#34d399'),
        bumpMap: velvetTex,
        bumpScale: 0.025,
      });
      const cushionGeo = new THREE.CylinderGeometry(1.75, 1.92, 0.42, 48, 8);
      // Puff cushion top gently
      const cPos = cushionGeo.attributes.position;
      for (let i = 0; i < cPos.count; i++) {
        const x = cPos.getX(i), y = cPos.getY(i), z = cPos.getZ(i);
        if (y > 0.05) {
          const rNorm = Math.min(1, Math.sqrt(x * x + z * z) / 1.75);
          cPos.setY(i, y + (1 - rNorm * rNorm) * 0.09);
        }
      }
      cushionGeo.computeVertexNormals();
      const cushion = new THREE.Mesh(cushionGeo, velvetMat);
      cushion.position.y = 0.21;
      cushion.castShadow = true; cushion.receiveShadow = true;
      stageGroup.add(cushion);
      supportY = 0.49;

      const brassRim = new THREE.Mesh(
        new THREE.TorusGeometry(1.94, 0.045, 16, 64).rotateX(Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: '#c89d54', roughness: 0.22, metalness: 0.95 })
      );
      brassRim.position.y = 0.045;
      stageGroup.add(brassRim);

      // Background dark green velvet ring box & warm amber glass bokeh bottles
      const bgBox = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.35, 2.1), velvetMat);
      bgBox.position.set(2.8, 0.68, -4.4);
      bgBox.rotation.y = -0.35;
      bgBox.castShadow = true;
      stageGroup.add(bgBox);

      const boxTrim = new THREE.Mesh(
        new THREE.BoxGeometry(2.44, 0.06, 2.14),
        new THREE.MeshStandardMaterial({ color: '#d4af37', metalness: 0.92, roughness: 0.2 })
      );
      boxTrim.position.set(2.8, 0.85, -4.4);
      boxTrim.rotation.y = -0.35;
      stageGroup.add(boxTrim);

      const amberGlass = new THREE.MeshPhysicalMaterial({
        color: '#b4692e', roughness: 0.12, metalness: 0.1, transmission: 0.55, thickness: 0.8, emissive: '#592908', emissiveIntensity: 0.35
      });
      for (const [bx, bz, bh, br] of [[-2.9, -4.8, 2.1, 0.62], [-1.7, -5.6, 1.65, 0.48]]) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(br, br, bh, 24), amberGlass);
        b.position.set(bx, bh * 0.5, bz);
        stageGroup.add(b);
      }
    }
  } else if (stageId === 'obsidian-suede-box') {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#e5d6c5',
      roughness: 0.84,
      metalness: 0.0,
      bumpMap: bumpTex,
      bumpScale: 0.014,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), stoneMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    stageGroup.add(floor);

    if (showProps) {
      const suedeMat = new THREE.MeshPhysicalMaterial({
        color: '#17171b',
        roughness: 0.92,
        metalness: 0.02,
        sheen: 0.65,
        sheenRoughness: 0.72,
        sheenColor: new THREE.Color('#475569'),
        bumpMap: bumpTex,
        bumpScale: 0.012,
      });
      const box = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.74, 3.2), suedeMat);
      box.position.set(0, 0.37, 0);
      box.rotation.y = 0.28;
      box.castShadow = true; box.receiveShadow = true;
      stageGroup.add(box);

      const innerCushion = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.14, 2.5), suedeMat);
      innerCushion.position.set(0, 0.78, 0);
      innerCushion.rotation.y = 0.28;
      innerCushion.castShadow = true; innerCushion.receiveShadow = true;
      stageGroup.add(innerCushion);
      supportY = 0.85;
    }
  } else if (stageId === 'cyclorama-packshot') {
    // True 3D L-curve cyclorama sweep
    const sweepPts = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      if (t < 0.5) {
        const z = THREE.MathUtils.lerp(12, -2.5, t / 0.5);
        sweepPts.push(new THREE.Vector2(z, 0));
      } else if (t < 0.78) {
        const a = ((t - 0.5) / 0.28) * (Math.PI / 2);
        sweepPts.push(new THREE.Vector2(-2.5 - Math.sin(a) * 3.8, 3.8 - Math.cos(a) * 3.8));
      } else {
        const y = THREE.MathUtils.lerp(3.8, 12.0, (t - 0.78) / 0.22);
        sweepPts.push(new THREE.Vector2(-6.3, y));
      }
    }
    const shapeGeo = new THREE.PlaneGeometry(28, 28, 1, sweepPts.length - 1);
    const pos = shapeGeo.attributes.position;
    const cols = shapeGeo.parameters.widthSegments + 1;
    for (let row = 0; row < sweepPts.length; row++) {
      const pt = sweepPts[row];
      for (let col = 0; col < cols; col++) {
        const idx = row * cols + col;
        pos.setY(idx, pt.y);
        pos.setZ(idx, pt.x);
      }
    }
    shapeGeo.computeVertexNormals();
    const cycMat = new THREE.MeshPhysicalMaterial({
      color: '#f8fafc',
      roughness: 0.28,
      metalness: 0.04,
      clearcoat: 0.25,
      clearcoatRoughness: 0.2,
      side: THREE.DoubleSide,
    });
    const cyc = new THREE.Mesh(shapeGeo, cycMat);
    cyc.receiveShadow = true;
    stageGroup.add(cyc);

    if (showProps) {
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(1.75, 1.85, 0.08, 64),
        new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.08, metalness: 0.05, clearcoat: 0.8 })
      );
      disc.position.y = 0.04;
      disc.receiveShadow = true;
      stageGroup.add(disc);
      supportY = 0.08;
    }
  } else if (stageId === 'sunlit-arch-linen') {
    const linenMat = new THREE.MeshStandardMaterial({
      color: '#e5dac9',
      roughness: 0.88,
      metalness: 0.0,
      bumpMap: bumpTex,
      bumpScale: 0.022,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), linenMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    stageGroup.add(floor);

    // Architectural arch back wall + sun-gobo louver bar casting warm light strips
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(18, 12, 0.6), linenMat);
    backWall.position.set(0, 6, -5.8);
    backWall.receiveShadow = true;
    stageGroup.add(backWall);

    const archColL = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 8, 28), linenMat);
    archColL.position.set(-4.2, 4, -3.5);
    archColL.castShadow = true; archColL.receiveShadow = true;
    stageGroup.add(archColL);

    // Window mullion gobo above camera-left so sunKeyLight projects warm diagonal shadow bars
    for (let i = -1; i <= 1; i++) {
      const goboBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 5.5, 0.45),
        new THREE.MeshBasicMaterial({ color: '#cbb9a4' })
      );
      goboBar.position.set(-4.8 + i * 1.45, 4.4, 2.5);
      goboBar.rotation.z = 0.32;
      goboBar.castShadow = true;
      stageGroup.add(goboBar);
    }

    if (showProps) {
      const ceramic = new THREE.Mesh(
        new THREE.CylinderGeometry(1.68, 1.62, 0.46, 48),
        new THREE.MeshPhysicalMaterial({ color: '#f3ece0', roughness: 0.45, clearcoat: 0.2, bumpMap: bumpTex, bumpScale: 0.008 })
      );
      ceramic.position.y = 0.23;
      ceramic.castShadow = true; ceramic.receiveShadow = true;
      stageGroup.add(ceramic);
      supportY = 0.46;
    }
  } else if (stageId === 'hdri-3d-dome') {
    const domeGeo = new THREE.SphereGeometry(48, 48, 32);
    const domeMat = createHDRiGroundDomeMaterial(opts.hdrTex || null, {
      worldRadius: 48,
      tripodHeight: 3.4,
      originPosition: new THREE.Vector3(0, 0, 0),
    });
    hdriDomeMesh = new THREE.Mesh(domeGeo, domeMat);
    hdriDomeMesh.name = 'HDRiGroundDome';
    stageGroup.add(hdriDomeMesh);

    const catcher = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.42 }));
    catcher.rotation.x = -Math.PI / 2;
    catcher.position.y = 0.002;
    catcher.receiveShadow = true;
    stageGroup.add(catcher);

    if (showProps) {
      const mirrorDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(1.65, 1.75, 0.12, 64),
        new THREE.MeshPhysicalMaterial({ color: '#18181b', roughness: 0.05, metalness: 0.9, clearcoat: 1.0 })
      );
      mirrorDisc.position.y = 0.06;
      mirrorDisc.receiveShadow = true;
      stageGroup.add(mirrorDisc);
      supportY = 0.12;
    }
  } else {
    // 'wave-silk-stage': WaveGroundPlugin-inspired undulating dark silk-satin
    const waveMat = new THREE.MeshPhysicalMaterial({
      color: '#2c2233',
      roughness: 0.42,
      metalness: 0.08,
      sheen: 0.95,
      sheenRoughness: 0.35,
      sheenColor: new THREE.Color('#e9c98e'),
      clearcoat: 0.18,
      bumpMap: bumpTex,
      bumpScale: 0.01,
    });
    animatedWaveMesh = new THREE.Mesh(createSculptedClothGeometry(28, 28, 84, 0.36, 0.72), waveMat);
    animatedWaveMesh.receiveShadow = true;
    animatedWaveMesh.userData._basePositions = animatedWaveMesh.geometry.attributes.position.array.slice();
    stageGroup.add(animatedWaveMesh);

    if (showProps) {
      const goldDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(1.58, 1.66, 0.24, 56),
        new THREE.MeshPhysicalMaterial({ color: '#1c1820', roughness: 0.18, metalness: 0.65, clearcoat: 0.5 })
      );
      goldDisc.position.y = 0.12;
      goldDisc.castShadow = true; goldDisc.receiveShadow = true;
      stageGroup.add(goldDisc);
      supportY = 0.24;

      const orbMat = new THREE.MeshStandardMaterial({ color: '#f3d79e', emissive: '#e0a94f', emissiveIntensity: 0.55, roughness: 0.2 });
      for (const [ox, oy, oz, r] of [[-3.1, 0.7, -4.6, 0.38], [2.9, 1.1, -5.2, 0.45], [-1.4, 1.6, -6.2, 0.32]]) {
        const orb = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 16), orbMat);
        orb.position.set(ox, oy, oz);
        stageGroup.add(orb);
      }
    }
  }

  // Subtle projected diamond caustic highlight plane right under the stone/ring base
  let causticMesh = null;
  if (opts.causticTex) {
    const cMat = new THREE.MeshBasicMaterial({
      map: opts.causticTex,
      color: new THREE.Color(stageSpec.causticTint || '#ffffff'),
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    causticMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.8), cMat);
    causticMesh.rotation.x = -Math.PI / 2;
    causticMesh.position.set(0.18, supportY + 0.004, 0.12);
    stageGroup.add(causticMesh);
  }

  return { stageSpec, supportY, animatedWaveMesh, hdriDomeMesh, causticMesh };
}
