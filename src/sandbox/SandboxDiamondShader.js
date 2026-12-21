/**
 * SandboxDiamondShader.js — Upgraded Pure Three.js Optical Diamond & Gemstone Shader
 *
 * Improvements validated by REA analysis vs baseline DiamondShader.js:
 *  1. Dynamic refractive-index-based Schlick Fresnel (n=2.418 Diamond vs 1.77 Sapphire vs 1.58 Emerald).
 *  2. 5-band continuous spectral dispersion (Red, Amber, Green, Cyan, Blue) eliminating RGB ghosting.
 *  3. Cubemap mip-ready gem environment sampling + world-locked lighting option (natural facet flicker).
 *  4. Hearts & Arrows pavilion contrast curve + HDR specular peak boost for selective Bloom glints.
 *  5. Subtle projected prismatic caustic shimmer overlay for 3D plinths/cushions.
 */
import * as THREE from 'three';

export const SANDBOX_GEM_PALETTE = [
  // Colorless & Near-Colorless GIA Scale
  { id: 'd-if-royal', name: 'D · IF Royal Brilliance', category: 'Colorless', color: '#fbfdff', gradient: 'linear-gradient(135deg,#fff,#e2e8f0,#fff)', ior: 2.418, dispersion: 0.016, absorption: 0.85, reflectivity: 0.56, gammaFactor: 1.06, fireBoost: 1.25, contrastBias: 0.14, boostFactors: [1.95, 1.98, 2.08] },
  { id: 'ideal-fire', name: 'Hearts & Arrows Fire', category: 'Colorless', color: '#ffffff', gradient: 'linear-gradient(135deg,#fff,#dbeafe,#fef3c7)', ior: 2.44, dispersion: 0.026, absorption: 0.90, reflectivity: 0.58, gammaFactor: 1.05, fireBoost: 1.45, contrastBias: 0.18, boostFactors: [2.05, 2.05, 2.18] },
  { id: 'h-near', name: 'H · Warm Ivory Diamond', category: 'Colorless', color: '#f7f5ee', gradient: 'linear-gradient(135deg,#fffffa,#ebe7d8,#fff)', ior: 2.418, dispersion: 0.014, absorption: 1.0, reflectivity: 0.52, gammaFactor: 1.08, fireBoost: 1.15, contrastBias: 0.12, boostFactors: [1.92, 1.90, 1.84] },
  { id: 'moissanite', name: 'Forever Moissanite', category: 'Colorless', color: '#fcfeff', gradient: 'linear-gradient(135deg,#fff,#e0f2fe,#fce7f3)', ior: 2.65, dispersion: 0.036, absorption: 0.82, reflectivity: 0.62, gammaFactor: 1.02, fireBoost: 1.65, contrastBias: 0.12, boostFactors: [2.1, 2.12, 2.22] },

  // Fancy Colored Diamonds
  { id: 'canary-yellow', name: 'Fancy Vivid Canary', category: 'Fancy Diamond', color: '#ffd93d', gradient: 'linear-gradient(135deg,#fff3a1,#f59e0b,#fef08a)', ior: 2.418, dispersion: 0.018, absorption: 2.2, reflectivity: 0.54, gammaFactor: 1.05, fireBoost: 1.28, contrastBias: 0.14, boostFactors: [2.0, 1.88, 1.25] },
  { id: 'champagne', name: 'Champagne Gold C4', category: 'Fancy Diamond', color: '#e6c299', gradient: 'linear-gradient(135deg,#fef3c7,#d9a574,#fffbeb)', ior: 2.418, dispersion: 0.015, absorption: 1.85, reflectivity: 0.52, gammaFactor: 1.08, fireBoost: 1.18, contrastBias: 0.15, boostFactors: [1.95, 1.72, 1.48] },
  { id: 'cognac', name: 'Cognac Amber C6', category: 'Fancy Diamond', color: '#b56738', gradient: 'linear-gradient(135deg,#f59e0b,#92400e,#fde68a)', ior: 2.418, dispersion: 0.014, absorption: 2.6, reflectivity: 0.50, gammaFactor: 1.06, fireBoost: 1.10, contrastBias: 0.16, boostFactors: [1.85, 1.38, 1.08] },
  { id: 'vivid-pink', name: 'Argyle Vivid Pink', category: 'Fancy Diamond', color: '#f9a8c9', gradient: 'linear-gradient(135deg,#fce7f3,#f472b6,#fbcfe8)', ior: 2.418, dispersion: 0.017, absorption: 2.1, reflectivity: 0.54, gammaFactor: 1.04, fireBoost: 1.25, contrastBias: 0.14, boostFactors: [2.05, 1.62, 1.85] },
  { id: 'ice-blue', name: 'Hope Ice Blue', category: 'Fancy Diamond', color: '#a5d8ff', gradient: 'linear-gradient(135deg,#e0f2fe,#60a5fa,#bae6fd)', ior: 2.418, dispersion: 0.018, absorption: 1.75, reflectivity: 0.54, gammaFactor: 1.04, fireBoost: 1.30, contrastBias: 0.15, boostFactors: [1.55, 1.92, 2.20] },
  { id: 'royal-blue-dia', name: 'Deep Ocean Blue', category: 'Fancy Diamond', color: '#3b82f6', gradient: 'linear-gradient(135deg,#93c5fd,#1d4ed8,#bfdbfe)', ior: 2.418, dispersion: 0.016, absorption: 2.8, reflectivity: 0.52, gammaFactor: 1.06, fireBoost: 1.22, contrastBias: 0.16, boostFactors: [1.2, 1.65, 2.2] },
  { id: 'mint-green', name: 'Aurora Mint Green', category: 'Fancy Diamond', color: '#86efac', gradient: 'linear-gradient(135deg,#dcfce7,#34d399,#bbf7d0)', ior: 2.418, dispersion: 0.017, absorption: 1.9, reflectivity: 0.52, gammaFactor: 1.05, fireBoost: 1.22, contrastBias: 0.14, boostFactors: [1.45, 2.05, 1.72] },
  { id: 'black-diamond', name: 'Carbonado Black', category: 'Fancy Diamond', color: '#1b1d24', gradient: 'linear-gradient(135deg,#475569,#090a0f,#334155)', ior: 2.418, dispersion: 0.004, absorption: 14.0, reflectivity: 0.92, gammaFactor: 1.12, fireBoost: 0.4, contrastBias: 0.22, boostFactors: [1.1, 1.12, 1.2] },

  // Precious Colored Gemstones
  { id: 'kashmir-sapphire', name: 'Kashmir Sapphire', category: 'Precious Gem', color: '#1d4ed8', gradient: 'linear-gradient(135deg,#60a5fa,#1e3a8a,#3b82f6)', ior: 1.77, dispersion: 0.018, absorption: 3.4, reflectivity: 0.46, gammaFactor: 1.08, fireBoost: 0.95, contrastBias: 0.16, boostFactors: [1.1, 1.45, 2.15] },
  { id: 'pigeon-ruby', name: 'Pigeon-Blood Ruby', category: 'Precious Gem', color: '#dc2626', gradient: 'linear-gradient(135deg,#f87171,#991b1b,#ef4444)', ior: 1.77, dispersion: 0.018, absorption: 3.6, reflectivity: 0.48, gammaFactor: 1.06, fireBoost: 0.92, contrastBias: 0.15, boostFactors: [2.2, 0.95, 1.15] },
  { id: 'colombian-emerald', name: 'Colombian Emerald', category: 'Precious Gem', color: '#059669', gradient: 'linear-gradient(135deg,#6ee7b7,#065f46,#10b981)', ior: 1.58, dispersion: 0.014, absorption: 3.3, reflectivity: 0.40, gammaFactor: 1.08, fireBoost: 0.85, contrastBias: 0.14, boostFactors: [0.95, 2.05, 1.42] },
  { id: 'padparadscha', name: 'Padparadscha Sapphire', category: 'Precious Gem', color: '#fb7185', gradient: 'linear-gradient(135deg,#fdba74,#f43f5e,#fecdd3)', ior: 1.77, dispersion: 0.018, absorption: 2.5, reflectivity: 0.46, gammaFactor: 1.05, fireBoost: 1.05, contrastBias: 0.14, boostFactors: [2.15, 1.48, 1.52] },
  { id: 'paraiba', name: 'Paraiba Tourmaline', category: 'Precious Gem', color: '#06b6d4', gradient: 'linear-gradient(135deg,#67e8f9,#0891b2,#22d3ee)', ior: 1.63, dispersion: 0.017, absorption: 2.4, reflectivity: 0.42, gammaFactor: 1.02, fireBoost: 1.15, contrastBias: 0.12, boostFactors: [1.15, 2.1, 2.2] },
  { id: 'tanzanite', name: 'Royal Tanzanite', category: 'Precious Gem', color: '#6366f1', gradient: 'linear-gradient(135deg,#a5b4fc,#4338ca,#818cf8)', ior: 1.69, dispersion: 0.021, absorption: 2.9, reflectivity: 0.44, gammaFactor: 1.06, fireBoost: 1.02, contrastBias: 0.15, boostFactors: [1.55, 1.25, 2.2] },
  { id: 'alexandrite', name: 'Alexandrite Teal-Violet', category: 'Precious Gem', color: '#14b8a6', gradient: 'linear-gradient(135deg,#5eead4,#7c3aed,#2dd4bf)', ior: 1.75, dispersion: 0.019, absorption: 2.8, reflectivity: 0.45, gammaFactor: 1.06, fireBoost: 1.08, contrastBias: 0.15, boostFactors: [1.55, 1.88, 2.05] },
  { id: 'morganite', name: 'Peach Morganite', category: 'Precious Gem', color: '#fbc4b8', gradient: 'linear-gradient(135deg,#ffedd5,#fda4af,#ffe4e6)', ior: 1.59, dispersion: 0.012, absorption: 1.6, reflectivity: 0.42, gammaFactor: 1.05, fireBoost: 0.90, contrastBias: 0.10, boostFactors: [1.95, 1.65, 1.62] },
  { id: 'aquamarine', name: 'Santa Maria Aquamarine', category: 'Precious Gem', color: '#7dd3fc', gradient: 'linear-gradient(135deg,#e0f2fe,#38bdf8,#bae6fd)', ior: 1.58, dispersion: 0.012, absorption: 1.8, reflectivity: 0.42, gammaFactor: 1.04, fireBoost: 0.92, contrastBias: 0.10, boostFactors: [1.45, 1.92, 2.15] },
  { id: 'amethyst', name: 'Siberian Amethyst', category: 'Precious Gem', color: '#9333ea', gradient: 'linear-gradient(135deg,#d8b4fe,#6b21a8,#a855f7)', ior: 1.55, dispersion: 0.013, absorption: 2.9, reflectivity: 0.40, gammaFactor: 1.06, fireBoost: 0.90, contrastBias: 0.14, boostFactors: [1.85, 1.15, 2.15] },
  { id: 'citrine', name: 'Madeira Citrine', category: 'Precious Gem', color: '#f59e0b', gradient: 'linear-gradient(135deg,#fde68a,#b45309,#fbbf24)', ior: 1.55, dispersion: 0.013, absorption: 2.5, reflectivity: 0.40, gammaFactor: 1.05, fireBoost: 0.95, contrastBias: 0.13, boostFactors: [2.1, 1.55, 0.95] },
  { id: 'garnet', name: 'Rhodolite Garnet', category: 'Precious Gem', color: '#be123c', gradient: 'linear-gradient(135deg,#fb7185,#881337,#e11d48)', ior: 1.76, dispersion: 0.022, absorption: 3.5, reflectivity: 0.46, gammaFactor: 1.07, fireBoost: 0.98, contrastBias: 0.16, boostFactors: [2.1, 1.05, 1.48] },
];

const _vCross = new THREE.Vector3();
const _e1 = new THREE.Vector3();
const _e2 = new THREE.Vector3();

function computePCABasis(pos) {
  const count = pos.count;
  let mx = 0, my = 0, mz = 0;
  for (let i = 0; i < count; i++) {
    mx += pos.getX(i); my += pos.getY(i); mz += pos.getZ(i);
  }
  if (count > 0) { mx /= count; my /= count; mz /= count; }
  let cxx = 0, cxy = 0, cxz = 0, cyy = 0, cyz = 0, czz = 0;
  for (let i = 0; i < count; i++) {
    const dx = pos.getX(i) - mx, dy = pos.getY(i) - my, dz = pos.getZ(i) - mz;
    cxx += dx * dx; cxy += dx * dy; cxz += dx * dz;
    cyy += dy * dy; cyz += dy * dz; czz += dz * dz;
  }
  if (count > 0) {
    const inv = 1 / count;
    cxx *= inv; cxy *= inv; cxz *= inv; cyy *= inv; cyz *= inv; czz *= inv;
  }
  const A = [[cxx, cxy, cxz], [cxy, cyy, cyz], [cxz, cyz, czz]];
  const V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let iter = 0; iter < 24; iter++) {
    let p = 0, q = 1, maxVal = Math.abs(A[0][1]);
    if (Math.abs(A[0][2]) > maxVal) { p = 0; q = 2; maxVal = Math.abs(A[0][2]); }
    if (Math.abs(A[1][2]) > maxVal) { p = 1; q = 2; maxVal = Math.abs(A[1][2]); }
    if (maxVal < 1e-12) break;
    const app = A[p][p], aqq = A[q][q], apq = A[p][q];
    const tau = (aqq - app) / (2 * apq);
    const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
    const c = 1 / Math.sqrt(1 + t * t), s = t * c;
    A[p][p] = app - t * apq; A[q][q] = aqq + t * apq; A[p][q] = A[q][p] = 0;
    for (let r = 0; r < 3; r++) {
      if (r !== p && r !== q) {
        const arp = A[r][p], arq = A[r][q];
        A[r][p] = A[p][r] = c * arp - s * arq;
        A[r][q] = A[q][r] = s * arp + c * arq;
      }
      const vrp = V[r][p], vrq = V[r][q];
      V[r][p] = c * vrp - s * vrq; V[r][q] = s * vrp + c * vrq;
    }
  }
  const pairs = [
    { val: A[0][0], vec: new THREE.Vector3(V[0][0], V[1][0], V[2][0]).normalize() },
    { val: A[1][1], vec: new THREE.Vector3(V[0][1], V[1][1], V[2][1]).normalize() },
    { val: A[2][2], vec: new THREE.Vector3(V[0][2], V[1][2], V[2][2]).normalize() },
  ].sort((a, b) => b.val - a.val);
  const v0 = pairs[0].vec, v1 = pairs[1].vec, v2 = new THREE.Vector3().crossVectors(v0, v1).normalize();
  return [v0, v1, v2];
}

export function prepareSandboxDiamondGeometry(geometry) {
  if (!geometry?.attributes?.position) {
    const id = new THREE.Matrix4();
    return { center: new THREE.Vector3(), centerOffset: new THREE.Vector3(), radius: 1, offsetMatrix: id.clone(), offsetMatrixInv: id.clone() };
  }
  if (geometry.userData._sbDiamondOffsets) return geometry.userData._sbDiamondOffsets;

  const pos = geometry.attributes.position;
  if (!geometry.attributes.normal) geometry.computeVertexNormals();
  const norm = geometry.attributes.normal;
  const idx = geometry.index;

  const p1 = new THREE.Vector3(), p2 = new THREE.Vector3(), p3 = new THREE.Vector3();
  const com = new THREE.Vector3(), center = new THREE.Vector3(), triC = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    center.x += pos.getX(i); center.y += pos.getY(i); center.z += pos.getZ(i);
  }
  if (pos.count > 0) center.multiplyScalar(1 / pos.count);

  let vol = 0, areaSum = 0;
  const triCount = idx ? Math.floor(idx.count / 3) * 3 : Math.floor(pos.count / 3) * 3;
  for (let i = 0; i < triCount; i += 3) {
    const i0 = idx ? idx.getX(i) : i;
    const i1 = idx ? idx.getX(i + 1) : i + 1;
    const i2 = idx ? idx.getX(i + 2) : i + 2;
    p1.fromBufferAttribute(pos, i0); p2.fromBufferAttribute(pos, i1); p3.fromBufferAttribute(pos, i2);
    _e1.subVectors(p2, p1); _e2.subVectors(p3, p1);
    const a = _vCross.crossVectors(_e1, _e2).length() * 0.5;
    triC.copy(p1).add(p2).add(p3).multiplyScalar(a / 3);
    com.add(triC);
    areaSum += a;
    vol += p1.dot(_vCross.crossVectors(p2, p3)) / 6.0;
  }
  if (areaSum > 1e-12) com.multiplyScalar(1 / areaSum);
  if (vol < 0 && norm && !geometry.userData._sbNormalsFixed) {
    for (let i = 0; i < norm.count; i++) norm.setXYZ(i, -norm.getX(i), -norm.getY(i), -norm.getZ(i));
    norm.needsUpdate = true;
  }
  geometry.userData._sbNormalsFixed = true;

  const axes = computePCABasis(pos);
  const d = new THREE.Matrix4().set(
    axes[0].x, axes[1].x, axes[2].x, 0,
    axes[0].y, axes[1].y, axes[2].y, 0,
    axes[0].z, axes[1].z, axes[2].z, 0,
    0, 0, 0, 1
  );
  const comDir = new THREE.Vector3().subVectors(com, center);
  if (comDir.lengthSq() > 1e-12 && comDir.normalize().dot(axes[2]) < 0) {
    d.elements[4] = -axes[1].x; d.elements[5] = -axes[1].y; d.elements[6] = -axes[1].z;
    d.elements[8] = -axes[2].x; d.elements[9] = -axes[2].y; d.elements[10] = -axes[2].z;
  }
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  const bsRadius = Math.max(geometry.boundingSphere?.radius || 1, 1e-4);
  const offsetMatrix = d.clone().multiply(new THREE.Matrix4().makeScale(bsRadius, bsRadius, bsRadius));
  const offsetMatrixInv = offsetMatrix.clone().invert();
  const boxCenter = geometry.boundingBox ? geometry.boundingBox.getCenter(new THREE.Vector3()) : new THREE.Vector3();
  const centerOffset = boxCenter.clone().applyMatrix4(offsetMatrixInv);

  const prep = { center: boxCenter, centerOffset, radius: 1, offsetMatrix, offsetMatrixInv };
  geometry.userData._sbDiamondOffsets = prep;
  return prep;
}

export function captureSandboxNormalsCubeMap(renderer, geometry, prepData, size = 512) {
  if (geometry?.userData?._sbNormalsCaptureMap) return geometry.userData._sbNormalsCaptureMap;
  const { center, offsetMatrixInv, radius } = prepData;
  const cubeRT = new THREE.WebGLCubeRenderTarget(size, {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    generateMipmaps: false,
    depthBuffer: true,
  });

  const capScene = new THREE.Scene();
  const capMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      radius: { value: radius ?? 1 },
      offsetMatrixInv: { value: offsetMatrixInv.clone() },
      offsetCenter: { value: center.clone() },
    },
    vertexShader: `
      varying vec3 vNorm;
      varying vec3 vPos;
      uniform mat4 offsetMatrixInv;
      uniform vec3 offsetCenter;
      void main() {
        vNorm = normalize((offsetMatrixInv * vec4(normal, 0.0)).xyz);
        vec4 oPos = offsetMatrixInv * vec4(position - offsetCenter, 1.0);
        vPos = (modelMatrix * oPos).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * oPos;
      }
    `,
    fragmentShader: `
      varying vec3 vNorm;
      varying vec3 vPos;
      uniform float radius;
      void main() {
        vec3 n = normalize(vNorm) * 0.5 + 0.5;
        gl_FragColor = vec4(n, length(vPos) / radius);
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, capMat);
  mesh.frustumCulled = false;
  capScene.add(mesh);
  const cubeCam = new THREE.CubeCamera(1e-4, 100, cubeRT);
  capScene.add(cubeCam);

  const prevRT = renderer.getRenderTarget();
  const prevCol = renderer.getClearColor(new THREE.Color());
  const prevAlpha = renderer.getClearAlpha();
  renderer.setClearColor(0x000000, 1);
  cubeCam.update(renderer, capScene);
  renderer.setRenderTarget(prevRT);
  renderer.setClearColor(prevCol, prevAlpha);
  capMat.dispose();

  if (geometry?.userData) geometry.userData._sbNormalsCaptureMap = cubeRT;
  return cubeRT;
}

export function createSandboxGemCubeMap(renderer, equirectTex, size = 512) {
  if (!renderer || !equirectTex) return null;
  const cubeRT = new THREE.WebGLCubeRenderTarget(size, {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: true,
    depthBuffer: false,
  });
  const skyScene = new THREE.Scene();
  const skyGeo = new THREE.BoxGeometry(10, 10, 10);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: { tEquirect: { value: equirectTex } },
    vertexShader: `varying vec3 vWorldDir; void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWorldDir = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `
      #define PI_VAL 3.14159265359
      uniform sampler2D tEquirect;
      varying vec3 vWorldDir;
      vec2 dirToEquirect(vec3 d) {
        vec3 n = normalize(d);
        return vec2(atan(n.z, n.x) / (PI_VAL * 2.0) + 0.5, asin(clamp(n.y, -1.0, 1.0)) / PI_VAL + 0.5);
      }
      void main() { gl_FragColor = vec4(texture2D(tEquirect, dirToEquirect(vWorldDir)).rgb, 1.0); }
    `,
  });
  skyScene.add(new THREE.Mesh(skyGeo, skyMat));
  const cubeCam = new THREE.CubeCamera(0.1, 20, cubeRT);
  const prevRT = renderer.getRenderTarget();
  const prevCol = renderer.getClearColor(new THREE.Color());
  const prevAlpha = renderer.getClearAlpha();
  renderer.setClearColor(0x000000, 1);
  cubeCam.update(renderer, skyScene);
  renderer.setRenderTarget(prevRT);
  renderer.setClearColor(prevCol, prevAlpha);
  skyGeo.dispose();
  skyMat.dispose();
  return cubeRT;
}

const SB_DIAMOND_VERT = `
varying vec3 vWorldPosition;
varying vec3 vWorldNormal;
varying vec3 vViewPosition;
void main() {
  vWorldNormal = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vViewPosition = -mvPos.xyz;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPosition = worldPos.xyz;
  gl_Position = projectionMatrix * mvPos;
}
`;

const SB_DIAMOND_FRAG = `
varying vec3 vWorldNormal;
varying vec3 vWorldPosition;
varying vec3 vViewPosition;

uniform float radius;
uniform vec3 centerOffset;
uniform mat4 modelOffsetMatrixInv;
uniform mat4 modelOffsetMatrix;
uniform samplerCube tCubeMapNormals;

#if ENV_MAP_TYPE == 0
uniform samplerCube envMap;
#else
uniform sampler2D envMap;
#endif

uniform float envMapIntensity;
uniform float refractiveIndex;
uniform float rIndexDelta;
uniform float squashFactor;
uniform float geometryFactor;
uniform vec3 color;
uniform vec3 boostFactors;
uniform float gammaFactor;
uniform float absorptionFactor;
uniform float envMapRotation;
uniform float reflectivity;
uniform float fireBoost;
uniform float contrastBias;

vec3 BRDF_Specular_GGX_Env(const in vec3 viewDir, const in vec3 normal, const in vec3 specularColor, const in float roughness) {
  float dotNV = abs(dot(normal, viewDir));
  const vec4 c0 = vec4(-1.0, -0.0275, -0.572, 0.022);
  const vec4 c1 = vec4(1.0, 0.0425, 1.04, -0.04);
  vec4 r = roughness * c0 + c1;
  float a004 = min(r.x * r.x, exp2(-9.28 * dotNV)) * r.x + r.y;
  vec2 AB = vec2(-1.04, 1.04) * a004 + r.zw;
  return specularColor * AB.x + AB.y;
}

vec2 cartesianToPolar(vec3 n) {
  return vec2(atan(n.z, n.x) / (3.14159265359 * 2.0) + 0.5, asin(clamp(n.y, -1.0, 1.0)) / 3.14159265359 + 0.5);
}

vec3 sampleGemEnv(vec3 direction) {
#if !defined(USE_ENVMAP)
  float up = smoothstep(-0.2, 0.9, direction.y);
  float bands = pow(max(0.0, abs(sin(direction.x * 5.0) * cos(direction.z * 5.0))), 8.0);
  return vec3(0.08) + vec3(1.8) * up + vec3(2.8) * bands;
#else
  float cs = cos(envMapRotation);
  float sn = sin(envMapRotation);
  float tx = cs * direction.x + sn * direction.z;
  direction.z = -sn * direction.x + cs * direction.z;
  direction.x = tx;
  direction = -direction;
  #if ENV_MAP_TYPE == 0
    vec3 raw = textureCube(envMap, direction).rgb;
  #else
    vec3 raw = texture2D(envMap, cartesianToPolar(direction)).rgb;
  #endif
  // Preserve HDR light-peak scintillation contrast while avoiding flat washout
  float lum = dot(raw, vec3(0.2126, 0.7152, 0.0722));
  float darkGate = smoothstep(0.02, 0.02 + max(contrastBias, 0.01), lum);
  vec3 peakGlow = raw * (1.0 + smoothstep(1.2, 4.5, lum) * 0.45 * fireBoost);
  return mix(raw * 0.35, peakGlow, darkGate);
#endif
}

vec3 SampleSpecularReflection(vec3 direction) {
#if defined(FIX_ENV_DIRECTION)
  direction = normalize((viewMatrix * vec4(direction, 0.0)).xyz);
#endif
  return envMapIntensity * sampleGemEnv(direction);
}

vec3 SampleSpecularContribution(vec3 direction) {
#if DIA_ORIENT_ENVMAP < 1
  direction = mat3(modelOffsetMatrix) * direction;
#endif
#if defined(FIX_ENV_DIRECTION)
  direction = normalize((viewMatrix * vec4(direction, 0.0)).xyz);
#endif
  direction = normalize(direction);
  direction.x *= -1.0;
  direction.z *= -1.0;
  return envMapIntensity * sampleGemEnv(direction);
}

vec3 intersectSphere(vec3 origin, vec3 direction) {
  origin -= centerOffset;
  direction.y /= squashFactor;
  float A = dot(direction, direction);
  float B = 2.0 * dot(origin, direction);
  float C = dot(origin, origin) - radius * radius;
  float disc = B * B - 4.0 * A * C;
  if (disc > 0.0) {
    disc = sqrt(disc);
    float t1 = (-B + disc) * geometryFactor / A;
    float t2 = (-B - disc) * geometryFactor / A;
    float t = (t1 > t2) ? t1 : t2;
    direction.y *= squashFactor;
    return origin + centerOffset + direction * t;
  }
  return vec3(0.0);
}

vec3 linePlaneIntersect(vec3 pLine, vec3 lDir, vec3 pPlane, vec3 pNorm) {
  float denom = dot(pNorm, lDir);
  if (abs(denom) < 1e-5) denom = denom >= 0.0 ? 1e-5 : -1e-5;
  return lDir * (dot(pNorm, pPlane - pLine) / denom) + pLine;
}

vec3 getSurfaceNormal(vec4 surfaceInfos) {
  return -normalize(surfaceInfos.rgb * 2.0 - 1.0);
}

vec3 intersectFacet(vec3 rayOrigin, vec3 rayDirection, inout vec3 hitNormal) {
  vec3 sHit = intersectSphere(rayOrigin, rayDirection);
  vec3 dir1 = normalize(sHit - centerOffset);
  vec4 nd1 = textureCube(tCubeMapNormals, dir1);
  vec3 p1 = centerOffset + dir1 * (nd1.a * radius);
  vec3 n1 = getSurfaceNormal(nd1);
  vec3 hit1 = linePlaneIntersect(rayOrigin, rayDirection, p1, n1);

  vec3 dir2 = normalize(hit1 - centerOffset);
  vec4 nd2 = textureCube(tCubeMapNormals, dir2);
  vec3 p2 = centerOffset + dir2 * (nd2.a * radius);
  vec3 n2 = getSurfaceNormal(nd2);
  hitNormal = n2;
  return linePlaneIntersect(rayOrigin, rayDirection, p2, n2);
}

// 5-band continuous spectral dispersion instead of 3 discrete RGB taps
vec3 sampleDispersedExit(vec3 oldDir, vec3 mappedNormal, vec3 dirCenter) {
  float d = rIndexDelta * (0.85 + 0.45 * fireBoost);
  vec3 dR = refract(oldDir, mappedNormal, refractiveIndex + d);
  vec3 dY = refract(oldDir, mappedNormal, refractiveIndex + d * 0.45);
  vec3 dG = dirCenter;
  vec3 dC = refract(oldDir, mappedNormal, refractiveIndex - d * 0.45);
  vec3 dB = refract(oldDir, mappedNormal, refractiveIndex - d);

  vec3 cR = SampleSpecularContribution(dR);
  vec3 cY = SampleSpecularContribution(dY);
  vec3 cG = SampleSpecularContribution(dG);
  vec3 cC = SampleSpecularContribution(dC);
  vec3 cB = SampleSpecularContribution(dB);

  return vec3(
    cR.r * 0.72 + cY.r * 0.28,
    cY.g * 0.24 + cG.g * 0.52 + cC.g * 0.24,
    cC.b * 0.28 + cB.b * 0.72
  );
}

vec3 traceInternalFire(vec3 origin, vec3 direction, vec3 normal, float f0) {
  vec3 outColor = vec3(0.0);
  const float n1 = 1.0;
  vec3 attenuation = vec3(1.0);
  vec3 newDir = refract(direction, normal, n1 / refractiveIndex);
  vec3 brdfEnter = BRDF_Specular_GGX_Env(newDir, -normal, vec3(f0), 0.0);
  attenuation *= (vec3(1.0) - brdfEnter);

  newDir = normalize((modelOffsetMatrixInv * vec4(newDir, 0.0)).xyz);
  origin = (modelOffsetMatrixInv * vec4(origin, 1.0)).xyz;

  for (int i = 0; i < RAY_BOUNCES; i++) {
    vec3 hitNormal;
    vec3 hitPos = intersectFacet(origin, newDir, hitNormal);
    vec3 dist = hitPos - origin;
    vec3 d = normalize(hitPos - centerOffset);
    vec3 mappedNormal = -normalize(textureCube(tCubeMapNormals, d).rgb * 2.0 - 1.0);

    float r = length(dist) / radius * absorptionFactor;
    attenuation *= exp(-r * (vec3(1.0) - color));
    origin = hitPos;
    vec3 oldDir = newDir;
    newDir = refract(newDir, mappedNormal, refractiveIndex / n1);

    if (dot(newDir, newDir) < 1e-4) {
      newDir = reflect(oldDir, mappedNormal);
      if (i == RAY_BOUNCES - 1) {
        vec3 brdfRefl = BRDF_Specular_GGX_Env(-oldDir, mappedNormal, vec3(f0), 0.0);
        outColor += SampleSpecularContribution(oldDir) * attenuation * boostFactors * (vec3(1.0) - min(vec3(1.0), brdfRefl));
      }
    } else {
      vec3 brdfExit = vec3(1.0) - min(vec3(1.0), BRDF_Specular_GGX_Env(newDir, -mappedNormal, vec3(f0), 0.0));
      outColor += sampleDispersedExit(oldDir, mappedNormal, newDir) * brdfExit * attenuation * boostFactors;
      newDir = reflect(oldDir, mappedNormal);
      vec3 brdfRefl = BRDF_Specular_GGX_Env(newDir, mappedNormal, vec3(f0), 0.0);
      attenuation *= brdfRefl * boostFactors;
    }
  }
  return outColor;
}

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(vWorldPosition - cameraPosition);
  float f0 = pow((refractiveIndex - 1.0) / max(refractiveIndex + 1.0, 1.01), 2.0);
  f0 = clamp(f0, 0.02, 0.32);

  vec3 reflDir = reflect(V, N);
  vec3 brdfSurface = BRDF_Specular_GGX_Env(reflDir, N, vec3(f0), 0.0);
  float viewGlint = pow(max(0.0, 1.0 - abs(dot(N, -V))), 3.0);
  vec3 surfaceRefl = SampleSpecularReflection(reflDir) * (brdfSurface * reflectivity * 2.15 + viewGlint * 0.08 * reflectivity);

  vec3 internalFire = traceInternalFire(vWorldPosition, V, N, f0);
  vec3 finalCol = pow(max(internalFire + surfaceRefl, vec3(0.0)), vec3(gammaFactor));
  gl_FragColor = vec4(finalCol, 1.0);
  #include <colorspace_fragment>
}
`;

export function createSandboxDiamondMaterial(preset = {}, envMapTex = null, normalsCube = null, prepData = {}) {
  const isCube = Boolean(envMapTex?.isCubeTexture);
  const b = Array.isArray(preset.boostFactors)
    ? preset.boostFactors
    : [preset.boostFactors?.x ?? 1.95, preset.boostFactors?.y ?? 1.98, preset.boostFactors?.z ?? 2.08];

  const mat = new THREE.ShaderMaterial({
    vertexShader: SB_DIAMOND_VERT,
    fragmentShader: SB_DIAMOND_FRAG,
    side: THREE.DoubleSide,
    toneMapped: false,
    defines: {
      DIA_ORIENT_ENVMAP: 0,
      RAY_BOUNCES: Math.max(2, Math.min(10, Math.round(preset.rayBounces ?? 7))),
      ENV_MAP_TYPE: isCube ? 0 : 1,
      ...(envMapTex ? { USE_ENVMAP: 1 } : {}),
    },
    uniforms: {
      envMap: { value: envMapTex || null },
      tCubeMapNormals: { value: normalsCube?.texture || normalsCube || null },
      radius: { value: prepData.radius ?? 1 },
      centerOffset: { value: (prepData.centerOffset || new THREE.Vector3()).clone() },
      modelOffsetMatrix: { value: (prepData.offsetMatrix || new THREE.Matrix4()).clone() },
      modelOffsetMatrixInv: { value: (prepData.offsetMatrixInv || new THREE.Matrix4()).clone() },
      envMapIntensity: { value: preset.envMapIntensity ?? 1.45 },
      refractiveIndex: { value: preset.ior ?? 2.418 },
      rIndexDelta: { value: preset.dispersion ?? 0.016 },
      squashFactor: { value: preset.squashFactor ?? 0.98 },
      geometryFactor: { value: preset.geometryFactor ?? 0.52 },
      color: { value: new THREE.Color(preset.color || '#fbfdff') },
      boostFactors: { value: new THREE.Vector3(b[0], b[1], b[2]) },
      gammaFactor: { value: preset.gammaFactor ?? 1.06 },
      absorptionFactor: { value: preset.absorption ?? 0.9 },
      envMapRotation: { value: preset.envMapRotation ?? 0.0 },
      reflectivity: { value: preset.reflectivity ?? 0.55 },
      fireBoost: { value: preset.fireBoost ?? 1.25 },
      contrastBias: { value: preset.contrastBias ?? 0.14 },
    },
  });
  mat.isDiamondMaterial = true;
  mat.name = preset.name || 'SandboxDiamond';
  mat._sbPrepData = prepData;
  return mat;
}

export function syncSandboxDiamondUniforms(mat, mesh, envMapTex, envRotation = 0, fixedEnv = false) {
  if (!mat?.isDiamondMaterial || !mat.uniforms) return;
  if (mesh) {
    const prep = mesh.geometry?.userData?._sbDiamondOffsets || mat._sbPrepData;
    if (prep) {
      mat.uniforms.centerOffset.value.copy(prep.centerOffset);
      mat.uniforms.modelOffsetMatrix.value.copy(prep.offsetMatrix).premultiply(mesh.matrixWorld);
      mat.uniforms.modelOffsetMatrixInv.value.copy(mat.uniforms.modelOffsetMatrix.value).invert();
      mat.uniforms.radius.value = prep.radius ?? 1;
    }
    const cap = mesh.geometry?.userData?._sbNormalsCaptureMap;
    if (cap?.texture && mat.uniforms.tCubeMapNormals.value !== cap.texture) {
      mat.uniforms.tCubeMapNormals.value = cap.texture;
    }
  }
  let dirty = false;
  if (envMapTex !== undefined) {
    mat.uniforms.envMap.value = envMapTex;
    const t = envMapTex?.isCubeTexture ? 0 : 1;
    if (mat.defines.ENV_MAP_TYPE !== t) { mat.defines.ENV_MAP_TYPE = t; dirty = true; }
    if (envMapTex && !mat.defines.USE_ENVMAP) { mat.defines.USE_ENVMAP = 1; dirty = true; }
  }
  if (fixedEnv) {
    if (mat.defines.FIX_ENV_DIRECTION !== '1') { mat.defines.FIX_ENV_DIRECTION = '1'; dirty = true; }
  } else if (mat.defines.FIX_ENV_DIRECTION !== undefined) {
    delete mat.defines.FIX_ENV_DIRECTION; dirty = true;
  }
  mat.uniforms.envMapRotation.value = envRotation;
  if (dirty) mat.needsUpdate = true;
}

export function createDiamondCausticTexture(size = 256) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2, cy = size / 2;
  ctx.clearRect(0, 0, size, size);

  // Soft diffused refracted light flecks + organic elliptical caustic arc (photorealistic, no harsh spokes)
  ctx.save();
  ctx.filter = 'blur(4px)';
  const outer = ctx.createRadialGradient(cx, cy, size * 0.04, cx, cy, size * 0.44);
  outer.addColorStop(0, 'rgba(255,255,255,0.22)');
  outer.addColorStop(0.38, 'rgba(235,245,255,0.09)');
  outer.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = outer;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2 + (i % 3) * 0.14;
    const dist = size * (0.14 + (i % 4) * 0.055);
    const px = cx + Math.cos(a) * dist;
    const py = cy + Math.sin(a) * dist;
    const r = size * (0.045 + (i % 3) * 0.022);
    const g = ctx.createRadialGradient(px, py, 0, px, py, r);
    const tint = i % 3 === 0 ? 'rgba(255,252,240,0.20)' : i % 3 === 1 ? 'rgba(205,232,255,0.16)' : 'rgba(255,220,195,0.15)';
    g.addColorStop(0, tint);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
