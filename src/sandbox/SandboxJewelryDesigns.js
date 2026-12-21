/**
 * SandboxJewelryDesigns.js — Parametric True-Facet Diamond Cuts & Architectural 3D Jewelry Settings
 *
 * Implements the 10 GIA/fancy diamond cuts + 6 procedural 3D luxury ring settings
 * (Cathedral Solitaire, Hidden Halo Pave, Toi-et-Moi Two-Stone, Trilogy, East-West Bezel,
 * and Floral Marquise Cluster) alongside studio GLB support and physical metal alloys.
 */
import * as THREE from 'three';

export const SANDBOX_GEM_CUTS = [
  { id: 'round', name: 'Round Brilliant', ratio: [1.0, 1.0], depth: 0.62, crown: 0.16, style: 'brilliant' },
  { id: 'radiant', name: 'Radiant Emerald-Bril', ratio: [1.0, 1.38], depth: 0.66, crown: 0.15, style: 'chamfer' },
  { id: 'oval', name: 'Oval Brilliant', ratio: [0.74, 1.12], depth: 0.61, crown: 0.16, style: 'brilliant' },
  { id: 'emerald-cut', name: 'Emerald Step-Cut', ratio: [0.76, 1.16], depth: 0.65, crown: 0.14, style: 'step' },
  { id: 'pear', name: 'Pear Teardrop', ratio: [0.74, 1.18], depth: 0.62, crown: 0.15, style: 'pear' },
  { id: 'marquise', name: 'Marquise Navette', ratio: [0.54, 1.24], depth: 0.61, crown: 0.15, style: 'marquise' },
  { id: 'cushion', name: 'Cushion Antique', ratio: [0.95, 1.02], depth: 0.66, crown: 0.17, style: 'cushion' },
  { id: 'princess', name: 'Princess Square', ratio: [0.98, 0.98], depth: 0.70, crown: 0.14, style: 'square' },
  { id: 'asscher', name: 'Royal Asscher', ratio: [0.96, 0.96], depth: 0.72, crown: 0.16, style: 'chamfer' },
  { id: 'heart', name: 'Heart Brilliant', ratio: [1.05, 1.0], depth: 0.60, crown: 0.15, style: 'heart' },
];

export const SANDBOX_RING_DESIGNS = [
  { id: 'cathedral-solitaire', name: 'Cathedral Micropavé Solitaire', kind: 'procedural', desc: 'Tapered split cathedral shank with 4-claw basket & micro-pavé bridge' },
  { id: 'hidden-halo', name: 'Hidden Halo Pavé', kind: 'procedural', desc: 'Fine knife-edge pavé band with wraparound diamond under-halo' },
  { id: 'toi-et-moi', name: 'Toi et Moi Dual Cut', kind: 'procedural', desc: 'Sculpted bypass duo pairing your primary cut with a Pear accent' },
  { id: 'trilogy-royal', name: 'Royal Three-Stone Trilogy', kind: 'procedural', desc: 'Hero center stone flanked by twin angled step/brilliant shoulders' },
  { id: 'east-west-bezel', name: 'Architectural East-West Bezel', kind: 'procedural', desc: 'Sleek sculptural full-bezel frame in horizontal modern alignment' },
  { id: 'floral-cluster', name: 'Marquise Floral Cluster', kind: 'procedural', desc: 'Asymmetric organic cluster of swirling marquise leaves & pavé ribbon' },
  { id: 'glb-solitaire-halo', name: 'Studio GLB · Solitaire Halo', kind: 'glb', path: '/models/solitaire_halo.glb', desc: 'High-mesh CAD Solitaire Halo ring model' },
  { id: 'glb-marquise', name: 'Studio GLB · Marquise Cluster', kind: 'glb', path: '/models/marquise_cluster.glb', desc: 'High-mesh CAD Marquise Cluster ring model' },
  { id: 'glb-dragonfly', name: 'Studio GLB · Dragonfly', kind: 'glb', path: '/models/ring.glb', desc: 'High-mesh CAD Dragonfly Marquisette ring' },
  { id: 'glb-cathedral', name: 'Studio GLB · Royal Cathedral', kind: 'glb', path: '/models/01_clean.glb', desc: 'High-mesh CAD Royal Cathedral ring' },
];

export const SANDBOX_METALS = [
  { id: 'platinum', name: 'Platinum 950', color: '#e6e8ee', roughness: 0.035, metalness: 1.0, clearcoat: 0.15, aniso: false, envInt: 1.35 },
  { id: 'yellow-18k', name: '18K Yellow Gold', color: '#e7bf67', roughness: 0.04, metalness: 1.0, clearcoat: 0.12, aniso: false, envInt: 1.3 },
  { id: 'rose-18k', name: '18K Rose Gold', color: '#e4a48d', roughness: 0.045, metalness: 1.0, clearcoat: 0.12, aniso: false, envInt: 1.3 },
  { id: 'champagne-14k', name: '14K Champagne', color: '#e5cf9b', roughness: 0.06, metalness: 1.0, clearcoat: 0.1, aniso: true, anisoFactor: 0.35, envInt: 1.25 },
  { id: 'brushed-platinum', name: 'Satin Brushed Pt', color: '#d9dce3', roughness: 0.22, metalness: 1.0, clearcoat: 0.08, aniso: true, anisoFactor: 0.65, envInt: 1.25 },
  { id: 'black-rhodium', name: 'Black Rhodium', color: '#2b2f38', roughness: 0.08, metalness: 1.0, clearcoat: 0.22, aniso: false, envInt: 1.4 },
];

function evalCutContour(style, t, rx, rz) {
  const cos = Math.cos(t);
  const sin = Math.sin(t);
  if (style === 'brilliant') {
    return [cos * rx, sin * rz];
  }
  if (style === 'cushion') {
    const p = 2.85;
    const sc = Math.sign(cos) * Math.pow(Math.abs(cos), 2 / p);
    const ss = Math.sign(sin) * Math.pow(Math.abs(sin), 2 / p);
    return [sc * rx, ss * rz];
  }
  if (style === 'square') {
    const m = Math.max(Math.abs(cos), Math.abs(sin), 1e-4);
    const blend = 0.88;
    const x = (cos / m) * blend + cos * (1 - blend);
    const z = (sin / m) * blend + sin * (1 - blend);
    return [x * rx, z * rz];
  }
  if (style === 'chamfer' || style === 'step') {
    // Octagonal super-rectangle with clean corner bevels
    const ax = Math.abs(cos), az = Math.abs(sin);
    const m = Math.max(ax, az, (ax + az) / 1.34);
    return [(cos / m) * rx, (sin / m) * rz];
  }
  if (style === 'marquise') {
    const pinch = Math.pow(Math.abs(cos), 1.45) * Math.sign(cos);
    const taper = Math.pow(Math.max(0.02, 1 - Math.abs(sin)), 0.42);
    return [cos * rx * (0.38 + 0.62 * taper) * 0.9 + pinch * rx * 0.1, sin * rz];
  }
  if (style === 'pear') {
    // Rounded belly at -z, pointed tip at +z
    const belly = sin < 0 ? 1.0 : Math.pow(Math.max(0.02, 1 - sin), 0.52);
    return [cos * rx * (0.28 + 0.72 * belly), sin * rz];
  }
  if (style === 'heart') {
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    return [(x / 16) * rx, (-y / 16) * rz];
  }
  return [cos * rx, sin * rz];
}

function pushTri(arr, uvArr, a, b, c) {
  arr.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  uvArr.push(a[0] * 0.5 + 0.5, a[2] * 0.5 + 0.5, b[0] * 0.5 + 0.5, b[2] * 0.5 + 0.5, c[0] * 0.5 + 0.5, c[2] * 0.5 + 0.5);
}

/**
 * Generates clean crisp-faceted non-indexed BufferGeometry for any diamond cut.
 * Ensures outward-facing triangle winding & per-facet flat normals for diamond ray optics.
 */
export function buildFacetedGemGeometry(cutId = 'round', scale = 1.0) {
  const spec = SANDBOX_GEM_CUTS.find((c) => c.id === cutId) || SANDBOX_GEM_CUTS[0];
  const rx = spec.ratio[0] * 0.5 * scale;
  const rz = spec.ratio[1] * 0.5 * scale;
  const totalDepth = spec.depth * scale;
  const crownH = spec.crown * scale;
  const girdleH = 0.032 * scale;
  const pavH = totalDepth - crownH - girdleH;

  const yTable = crownH;
  const yStar = crownH * 0.52;
  const yGirdleTop = girdleH * 0.5;
  const yGirdleBot = -girdleH * 0.5;
  const yPavMid = -girdleH * 0.5 - pavH * 0.45;
  const yCulet = -girdleH * 0.5 - pavH;

  const segs = spec.style === 'step' || spec.style === 'chamfer' ? 16 : 24;
  const pos = [];
  const uvs = [];

  const ringPts = (radialScale, y, phase = 0) => {
    const out = [];
    for (let i = 0; i < segs; i++) {
      const t = (i / segs) * Math.PI * 2 + phase;
      const [px, pz] = evalCutContour(spec.style, t, rx * radialScale, rz * radialScale);
      out.push([px, y, pz]);
    }
    return out;
  };

  const tableRing = ringPts(spec.style === 'step' ? 0.64 : 0.57, yTable, 0);
  const starRing = ringPts(spec.style === 'step' ? 0.82 : 0.78, yStar, (Math.PI / segs));
  const girdleTop = ringPts(1.0, yGirdleTop, 0);
  const girdleBot = ringPts(1.0, yGirdleBot, 0);
  const pavMid = ringPts(spec.style === 'step' ? 0.56 : 0.48, yPavMid, (Math.PI / segs));

  const tableCenter = [0, yTable, 0];
  const culet = [0, yCulet, 0];

  for (let i = 0; i < segs; i++) {
    const ni = (i + 1) % segs;

    // 1. Crown Table Fan (normal +Y)
    pushTri(pos, uvs, tableCenter, tableRing[ni], tableRing[i]);

    // 2. Crown Star & Bezel Facets (staggered)
    pushTri(pos, uvs, tableRing[i], tableRing[ni], starRing[i]);
    pushTri(pos, uvs, tableRing[ni], starRing[ni], starRing[i]);
    pushTri(pos, uvs, starRing[i], girdleTop[ni], girdleTop[i]);
    pushTri(pos, uvs, starRing[i], starRing[ni], girdleTop[ni]);

    // 3. Girdle Band
    pushTri(pos, uvs, girdleTop[i], girdleTop[ni], girdleBot[i]);
    pushTri(pos, uvs, girdleBot[i], girdleTop[ni], girdleBot[ni]);

    // 4. Pavilion Step / Upper & Lower Main Facets (normal pointing down-outward)
    pushTri(pos, uvs, girdleBot[i], girdleBot[ni], pavMid[i]);
    pushTri(pos, uvs, girdleBot[ni], pavMid[ni], pavMid[i]);
    pushTri(pos, uvs, pavMid[i], pavMid[ni], culet);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function createBandTube(points, radius = 0.068, radialSegs = 18, tubularSegs = 72) {
  const curve = new THREE.CatmullRomCurve3(points, true);
  return new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, true);
}

function createClassicShankPoints(radius = 0.78, pinchTop = 0.0) {
  const pts = [];
  const n = 32;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = Math.cos(a) * radius;
    const y = Math.sin(a) * radius + radius;
    const squeeze = 1 - pinchTop * Math.pow(Math.max(0, Math.sin(a)), 3);
    pts.push(new THREE.Vector3(x * squeeze, y, 0));
  }
  return pts;
}

function createProngMesh(x, yBase, z, height, radius = 0.028, inwardX = 0, inwardZ = 0, mat) {
  const pts = [
    new THREE.Vector3(x, yBase, z),
    new THREE.Vector3(x * 0.94 + inwardX * 0.2, yBase + height * 0.65, z * 0.94 + inwardZ * 0.2),
    new THREE.Vector3(x * 0.84 + inwardX, yBase + height, z * 0.84 + inwardZ),
  ];
  const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, radius, 12, false);
  const prong = new THREE.Mesh(geo, mat);
  prong.castShadow = true;
  prong.receiveShadow = true;
  const tip = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.15, 12, 10), mat);
  tip.position.copy(pts[2]);
  tip.castShadow = true;
  const g = new THREE.Group();
  g.add(prong, tip);
  return g;
}

function addPaveArc(group, radius, tubeRadius, angleStart, angleEnd, count, stoneMat, seatMat, zOffset = 0) {
  const smallGeo = buildFacetedGemGeometry('round', 0.055);
  for (let i = 0; i <= count; i++) {
    const t = i / Math.max(1, count);
    const a = THREE.MathUtils.lerp(angleStart, angleEnd, t);
    const cx = Math.cos(a) * (radius + tubeRadius * 0.92);
    const cy = Math.sin(a) * (radius + tubeRadius * 0.92) + radius;
    const gem = new THREE.Mesh(smallGeo, stoneMat);
    gem.name = `pave_diamond_${i}`;
    gem.userData._aurumCategory = 'gem';
    gem.userData._aurumRole = 'accent';
    gem.position.set(cx, cy, zOffset);
    gem.rotation.z = a - Math.PI / 2;
    group.add(gem);

    if (seatMat && i % 1 === 0) {
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), seatMat);
      bead.position.set(cx, cy, zOffset + (i % 2 === 0 ? 0.032 : -0.032));
      group.add(bead);
    }
  }
}

/**
 * Builds a complete, resting-on-y=0 parametric 3D jewelry ring group.
 * Marks hero & accent diamond meshes via userData._aurumCategory = 'gem' and metals = 'metal'.
 */
export function buildProceduralRingDesign(designId, gemCutId, makeMetalMat, makeGemMat, makeAccentGemMat) {
  const root = new THREE.Group();
  root.name = `Design_${designId}`;
  const metalMat = makeMetalMat();
  const heroMat = makeGemMat();
  const accentMat = makeAccentGemMat ? makeAccentGemMat() : heroMat;

  const cutSpec = SANDBOX_GEM_CUTS.find((c) => c.id === gemCutId) || SANDBOX_GEM_CUTS[0];
  const ringRad = 0.78;

  // Shared tapered cathedral / plain shank helper
  if (designId === 'cathedral-solitaire') {
    const shankGeo = createBandTube(createClassicShankPoints(ringRad, 0.06), 0.062);
    const shank = new THREE.Mesh(shankGeo, metalMat);
    shank.name = 'Metal_Cathedral_Shank';
    shank.userData._aurumCategory = 'metal';
    shank.castShadow = true; shank.receiveShadow = true;
    root.add(shank);

    // Split cathedral shoulders sweeping up toward basket
    for (const side of [-1, 1]) {
      const shoulder = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.56, ringRad * 1.62, 0),
        new THREE.Vector3(side * 0.30, ringRad * 2.02, 0),
        new THREE.Vector3(side * 0.14, ringRad * 2.18, 0),
      ]);
      const m = new THREE.Mesh(new THREE.TubeGeometry(shoulder, 18, 0.034, 12, false), metalMat);
      m.name = `Metal_Shoulder_${side > 0 ? 'R' : 'L'}`;
      m.userData._aurumCategory = 'metal';
      m.castShadow = true;
      root.add(m);
    }

    // Gallery rail ring
    const colGeo = new THREE.TorusGeometry(0.24 * Math.min(1.2, cutSpec.ratio[0] + 0.15), 0.024, 12, 32);
    colGeo.rotateX(Math.PI / 2);
    const collar = new THREE.Mesh(colGeo, metalMat);
    collar.position.set(0, ringRad * 2 + 0.20, 0);
    collar.userData._aurumCategory = 'metal';
    collar.castShadow = true;
    root.add(collar);

    // Hero stone
    const heroScale = 0.74;
    const heroGeo = buildFacetedGemGeometry(gemCutId, heroScale);
    const heroMesh = new THREE.Mesh(heroGeo, heroMat);
    heroMesh.name = `Hero_Diamond_${gemCutId}`;
    heroMesh.userData._aurumCategory = 'gem';
    heroMesh.userData._aurumRole = 'hero';
    heroMesh.position.set(0, ringRad * 2 + 0.32, 0);
    heroMesh.castShadow = true;
    root.add(heroMesh);

    // 4 Eagle prongs matching cut footprint
    const px = cutSpec.ratio[0] * 0.5 * heroScale * 0.78;
    const pz = cutSpec.ratio[1] * 0.5 * heroScale * 0.78;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const prong = createProngMesh(sx * px, ringRad * 2 + 0.10, sz * pz, 0.30, 0.024, -sx * 0.015, -sz * 0.015, metalMat);
        prong.traverse((o) => { if (o.isMesh) o.userData._aurumCategory = 'metal'; });
        root.add(prong);
      }
    }
    addPaveArc(root, ringRad, 0.062, Math.PI * 0.18, Math.PI * 0.42, 6, accentMat, metalMat, 0);
    addPaveArc(root, ringRad, 0.062, Math.PI * 0.58, Math.PI * 0.82, 6, accentMat, metalMat, 0);
  } else if (designId === 'hidden-halo') {
    const shankGeo = createBandTube(createClassicShankPoints(ringRad, 0.02), 0.056);
    const shank = new THREE.Mesh(shankGeo, metalMat);
    shank.userData._aurumCategory = 'metal';
    shank.castShadow = true; shank.receiveShadow = true;
    root.add(shank);

    const haloR = 0.25 * Math.max(cutSpec.ratio[0], cutSpec.ratio[1]);
    const haloRing = new THREE.Mesh(new THREE.TorusGeometry(haloR, 0.024, 12, 36).rotateX(Math.PI / 2), metalMat);
    haloRing.position.set(0, ringRad * 2 + 0.18, 0);
    haloRing.userData._aurumCategory = 'metal';
    root.add(haloRing);

    // Wraparound micro-halo diamonds
    const haloGemGeo = buildFacetedGemGeometry('round', 0.048);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const g = new THREE.Mesh(haloGemGeo, accentMat);
      g.userData._aurumCategory = 'gem'; g.userData._aurumRole = 'accent';
      g.position.set(Math.cos(a) * (haloR + 0.02), ringRad * 2 + 0.19, Math.sin(a) * (haloR + 0.02));
      g.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9);
      root.add(g);
    }

    const heroScale = 0.72;
    const heroMesh = new THREE.Mesh(buildFacetedGemGeometry(gemCutId, heroScale), heroMat);
    heroMesh.name = `Hero_Diamond_${gemCutId}`;
    heroMesh.userData._aurumCategory = 'gem'; heroMesh.userData._aurumRole = 'hero';
    heroMesh.position.set(0, ringRad * 2 + 0.30, 0);
    heroMesh.castShadow = true;
    root.add(heroMesh);

    const px = cutSpec.ratio[0] * 0.5 * heroScale * 0.76;
    const pz = cutSpec.ratio[1] * 0.5 * heroScale * 0.76;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const p = createProngMesh(sx * px, ringRad * 2 + 0.08, sz * pz, 0.30, 0.022, -sx * 0.012, -sz * 0.012, metalMat);
        p.traverse((o) => { if (o.isMesh) o.userData._aurumCategory = 'metal'; });
        root.add(p);
      }
    }
    addPaveArc(root, ringRad, 0.056, Math.PI * 0.12, Math.PI * 0.44, 8, accentMat, metalMat, 0);
    addPaveArc(root, ringRad, 0.056, Math.PI * 0.56, Math.PI * 0.88, 8, accentMat, metalMat, 0);
  } else if (designId === 'toi-et-moi') {
    // Open sculpted bypass shank
    const pts = [];
    for (let i = 0; i <= 36; i++) {
      const a = Math.PI * 0.62 + (i / 36) * Math.PI * 1.76;
      const zShift = ((i / 36) - 0.5) * 0.28;
      pts.push(new THREE.Vector3(Math.cos(a) * ringRad, Math.sin(a) * ringRad + ringRad, zShift));
    }
    const bypass = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.058, 16, false), metalMat);
    bypass.userData._aurumCategory = 'metal';
    bypass.castShadow = true;
    root.add(bypass);

    const g1 = new THREE.Mesh(buildFacetedGemGeometry(gemCutId, 0.64), heroMat);
    g1.name = `Hero_Stone_1_${gemCutId}`;
    g1.userData._aurumCategory = 'gem'; g1.userData._aurumRole = 'hero';
    g1.position.set(-0.21, ringRad * 2 + 0.24, 0.10);
    g1.rotation.set(0.06, 0.18, 0.18);
    g1.castShadow = true;
    root.add(g1);

    const g2 = new THREE.Mesh(buildFacetedGemGeometry('pear', 0.60), accentMat);
    g2.name = 'Hero_Stone_2_Pear';
    g2.userData._aurumCategory = 'gem'; g2.userData._aurumRole = 'accent';
    g2.position.set(0.21, ringRad * 2 + 0.22, -0.10);
    g2.rotation.set(-0.08, -0.22, -0.18);
    g2.castShadow = true;
    root.add(g2);

    // Sculpted prong collars under both stones
    for (const [cx, cz] of [[-0.21, 0.10], [0.21, -0.10]]) {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.10, 0.14, 16), metalMat);
      base.position.set(cx, ringRad * 2 + 0.11, cz);
      base.userData._aurumCategory = 'metal';
      root.add(base);
    }
  } else if (designId === 'trilogy-royal') {
    const shank = new THREE.Mesh(createBandTube(createClassicShankPoints(ringRad, 0.04), 0.06), metalMat);
    shank.userData._aurumCategory = 'metal';
    shank.castShadow = true;
    root.add(shank);

    const hero = new THREE.Mesh(buildFacetedGemGeometry(gemCutId, 0.72), heroMat);
    hero.userData._aurumCategory = 'gem'; hero.userData._aurumRole = 'hero';
    hero.position.set(0, ringRad * 2 + 0.30, 0);
    hero.castShadow = true;
    root.add(hero);

    for (const side of [-1, 1]) {
      const sideGem = new THREE.Mesh(buildFacetedGemGeometry('emerald-cut', 0.38), accentMat);
      sideGem.userData._aurumCategory = 'gem'; sideGem.userData._aurumRole = 'accent';
      sideGem.position.set(side * 0.42, ringRad * 2 + 0.16, 0);
      sideGem.rotation.z = -side * 0.34;
      sideGem.castShadow = true;
      root.add(sideGem);

      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.09, 0.12, 16), metalMat);
      cup.position.set(side * 0.40, ringRad * 2 + 0.08, 0);
      cup.rotation.z = -side * 0.34;
      cup.userData._aurumCategory = 'metal';
      root.add(cup);
    }
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const px = cutSpec.ratio[0] * 0.5 * 0.72 * 0.78;
        const pz = cutSpec.ratio[1] * 0.5 * 0.72 * 0.78;
        const p = createProngMesh(sx * px, ringRad * 2 + 0.09, sz * pz, 0.29, 0.023, -sx * 0.015, -sz * 0.015, metalMat);
        p.traverse((o) => { if (o.isMesh) o.userData._aurumCategory = 'metal'; });
        root.add(p);
      }
    }
  } else if (designId === 'east-west-bezel') {
    const shank = new THREE.Mesh(createBandTube(createClassicShankPoints(ringRad, 0.03), 0.068), metalMat);
    shank.userData._aurumCategory = 'metal';
    shank.castShadow = true;
    root.add(shank);

    const scale = 0.74;
    const hero = new THREE.Mesh(buildFacetedGemGeometry(gemCutId, scale), heroMat);
    hero.userData._aurumCategory = 'gem'; hero.userData._aurumRole = 'hero';
    hero.position.set(0, ringRad * 2 + 0.24, 0);
    hero.rotation.y = Math.PI / 2;
    hero.castShadow = true;
    root.add(hero);

    // Sculpted gold bezel wall hugging cut silhouette
    const bezelPts = [];
    for (let i = 0; i < 32; i++) {
      const t = (i / 32) * Math.PI * 2;
      const [bx, bz] = evalCutContour(cutSpec.style, t, cutSpec.ratio[0] * 0.52 * scale, cutSpec.ratio[1] * 0.52 * scale);
      bezelPts.push(new THREE.Vector3(bz, ringRad * 2 + 0.22, bx));
    }
    const bezel = new THREE.Mesh(createBandTube(bezelPts, 0.042, 14, 64), metalMat);
    bezel.userData._aurumCategory = 'metal';
    bezel.castShadow = true;
    root.add(bezel);

    const underCup = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 0.15, 24), metalMat);
    underCup.position.set(0, ringRad * 2 + 0.11, 0);
    underCup.userData._aurumCategory = 'metal';
    root.add(underCup);
  } else {
    // 'floral-cluster': Organic split-band marquise flower cluster
    for (const sZ of [-0.075, 0.075]) {
      const pts = createClassicShankPoints(ringRad, 0.03).map((v) => new THREE.Vector3(v.x, v.y, sZ * Math.max(0.25, v.y / (ringRad * 2))));
      const arm = new THREE.Mesh(createBandTube(pts, 0.042, 14, 64), metalMat);
      arm.userData._aurumCategory = 'metal';
      arm.castShadow = true;
      root.add(arm);
    }
    const center = new THREE.Mesh(buildFacetedGemGeometry(gemCutId, 0.48), heroMat);
    center.userData._aurumCategory = 'gem'; center.userData._aurumRole = 'hero';
    center.position.set(0, ringRad * 2 + 0.24, 0);
    center.castShadow = true;
    root.add(center);

    const petalGeo = buildFacetedGemGeometry('marquise', 0.34);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const petal = new THREE.Mesh(petalGeo, i % 2 === 0 ? heroMat : accentMat);
      petal.userData._aurumCategory = 'gem'; petal.userData._aurumRole = 'accent';
      petal.position.set(Math.cos(a) * 0.31, ringRad * 2 + 0.19, Math.sin(a) * 0.31);
      petal.rotation.set(0.22 * Math.sin(a), -a + Math.PI / 2, -0.22 * Math.cos(a));
      petal.castShadow = true;
      root.add(petal);
    }
    addPaveArc(root, ringRad, 0.044, Math.PI * 0.15, Math.PI * 0.40, 6, accentMat, metalMat, 0.055);
    addPaveArc(root, ringRad, 0.044, Math.PI * 0.60, Math.PI * 0.85, 6, accentMat, metalMat, -0.055);
  }

  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  if (!box.isEmpty()) {
    const center = box.getCenter(new THREE.Vector3());
    root.position.set(-center.x, -box.min.y, -center.z);
    root.updateMatrixWorld(true);
  }
  return root;
}
