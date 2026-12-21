import * as THREE from 'three';

const BLUR_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

function createSeparableBlurMaterial(kernelRadius, sigma) {
  return new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    defines: {
      KERNEL_RADIUS: kernelRadius,
      SIGMA: sigma,
    },
    uniforms: {
      colorTexture1: { value: null },
      texSize: { value: new THREE.Vector2(512, 512) },
      direction: { value: new THREE.Vector2(1, 0) },
      clampFlag: { value: 0 },
      dpr: { value: 1 },
    },
    vertexShader: BLUR_VERTEX,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D colorTexture1;
      uniform vec2 texSize;
      uniform vec2 direction;
      uniform float clampFlag;
      uniform float dpr;

      float gaussianPdf(in float x, in float sigma) {
        return 0.39894 * exp(-0.5 * x * x / (sigma * sigma)) / sigma;
      }

      vec4 sampleWeighted(vec2 uv) {
        vec4 c = texture2D(colorTexture1, clamp(uv, vec2(0.0005), vec2(0.9995)));
        float maxVal = mix(1e4, 1.0, clampFlag);
        c.rgb = clamp(c.rgb, vec3(0.0), vec3(maxVal));
        return c;
      }

      void main() {
        vec2 invSize = 1.0 / max(texSize, vec2(1.0));
        float fSigma = float(SIGMA);
        float w0 = gaussianPdf(0.0, fSigma);
        vec4 center = sampleWeighted(vUv);

        vec3 rgbSum = center.rgb * center.a * w0;
        float alphaWeightSum = center.a * w0;
        float rawAlphaSum = center.a * w0;
        float totalWeight = w0;

        for (int i = 1; i < KERNEL_RADIUS; i++) {
          float x = float(i);
          float w = gaussianPdf(x, fSigma);
          vec2 uvOff = direction * invSize * x * max(dpr, 1.0);
          vec4 s1 = sampleWeighted(vUv + uvOff);
          vec4 s2 = sampleWeighted(vUv - uvOff);
          rgbSum += (s1.rgb * s1.a + s2.rgb * s2.a) * w;
          alphaWeightSum += (s1.a + s2.a) * w;
          rawAlphaSum += (s1.a + s2.a) * w;
          totalWeight += 2.0 * w;
        }

        vec3 outRgb = alphaWeightSum > 1e-5 ? (rgbSum / alphaWeightSum) : center.rgb;
        float outA = rawAlphaSum / max(totalWeight, 1e-5);
        gl_FragColor = vec4(outRgb, outA);
      }
    `,
  });
}

const ATLAS_PACK_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D Texture;
  uniform sampler2D TextureBlur1;
  uniform sampler2D TextureBlur2;
  uniform sampler2D TextureBlur3;
  uniform sampler2D TextureBlur4;
  uniform sampler2D TextureBlur5;
  uniform sampler2D TextureBlur6;

  void main() {
    float yRange = floor(1.0 - log2(max(1.0 - vUv.y, 1e-5))) - 1.0;
    float powRange = pow(2.0, yRange + 1.0);
    vec2 texCoord = vec2(0.5 * powRange * vUv.x, 2.0 - powRange * (1.0 - vUv.y));
    texCoord = clamp(texCoord, vec2(0.0), vec2(1.0));
    vec4 color = vec4(0.0);
    if (yRange < 0.01) color = texture2D(Texture, texCoord);
    else if (yRange < 1.01) color = texture2D(TextureBlur1, texCoord);
    else if (yRange < 2.01) color = texture2D(TextureBlur2, texCoord);
    else if (yRange < 3.01) color = texture2D(TextureBlur3, texCoord);
    else if (yRange < 4.01) color = texture2D(TextureBlur4, texCoord);
    else if (yRange < 5.01) color = texture2D(TextureBlur5, texCoord);
    else color = texture2D(TextureBlur6, texCoord);
    gl_FragColor = color;
  }
`;

export class GemRefractionPass {
  constructor(renderer, scene, camera, width, height) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.nMips = 6;
    this.width = Math.max(64, Math.floor(width));
    this.height = Math.max(64, Math.floor(height));
    this.dpr = 1;

    const rtOpts = {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
      generateMipmaps: false,
      depthBuffer: true,
    };
    this.refractionRT = new THREE.WebGLRenderTarget(this.width, this.height, rtOpts);

    const blurOpts = {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
      generateMipmaps: false,
      depthBuffer: false,
    };
    this.mipTargets = [];
    this.tempTargets = [];
    this.blurMaterials = [];
    const kernels = [3, 5, 7, 9, 11, 13];
    for (let i = 0; i < this.nMips; i++) {
      const scale = i === 0 ? 0.5 : 0.25;
      const mw = Math.max(32, Math.floor(this.width * scale));
      const mh = Math.max(32, Math.floor(this.height * scale));
      this.mipTargets.push(new THREE.WebGLRenderTarget(mw, mh, blurOpts));
      this.tempTargets.push(new THREE.WebGLRenderTarget(mw, mh, blurOpts));
      this.blurMaterials.push(createSeparableBlurMaterial(kernels[i], kernels[i]));
    }

    this.mipAtlasRT = new THREE.WebGLRenderTarget(this.width, this.height * 2, blurOpts);
    this.atlasMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        Texture: { value: this.refractionRT.texture },
        TextureBlur1: { value: this.mipTargets[0].texture },
        TextureBlur2: { value: this.mipTargets[1].texture },
        TextureBlur3: { value: this.mipTargets[2].texture },
        TextureBlur4: { value: this.mipTargets[3].texture },
        TextureBlur5: { value: this.mipTargets[4].texture },
        TextureBlur6: { value: this.mipTargets[5].texture },
      },
      vertexShader: BLUR_VERTEX,
      fragmentShader: ATLAS_PACK_FRAGMENT,
    });

    this.quadScene = new THREE.Scene();
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadGeo = new THREE.PlaneGeometry(2, 2);
    this.quadMesh = new THREE.Mesh(this.quadGeo, this.atlasMat);
    this.quadScene.add(this.quadMesh);
  }

  setSize(width, height, dpr = 1) {
    this.dpr = dpr;
    const w = Math.max(64, Math.floor(width * dpr));
    const h = Math.max(64, Math.floor(height * dpr));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.refractionRT.setSize(w, h);
    this.mipAtlasRT.setSize(w, h * 2);
    for (let i = 0; i < this.nMips; i++) {
      const scale = i === 0 ? 0.5 : 0.25;
      const mw = Math.max(32, Math.floor(w * scale));
      const mh = Math.max(32, Math.floor(h * scale));
      this.mipTargets[i].setSize(mw, mh);
      this.tempTargets[i].setSize(mw, mh);
    }
  }

  renderIfNeeded(modelGroup) {
    if (!modelGroup) return null;
    const inclusionMeshes = [];
    const allMeshes = [];

    this.scene.traverse((obj) => {
      if (!obj.isMesh) return;
      allMeshes.push({ obj, vis: obj.visible });
      if (obj.material?.isDiamondMaterial && obj.material.userData?._gemInclusions?.hasInclusions) {
        inclusionMeshes.push(obj);
      }
    });

    if (inclusionMeshes.length === 0) {
      for (const { obj } of allMeshes) {
        if (obj.material?.isDiamondMaterial && obj.material.uniforms?.transmissionMode) {
          obj.material.uniforms.transmissionMode.value = 2;
        }
      }
      return null;
    }

    const prevTarget = this.renderer.getRenderTarget();
    const prevBg = this.scene.background;
    const prevClearCol = this.renderer.getClearColor(new THREE.Color());
    const prevClearAlpha = this.renderer.getClearAlpha();

    const incSet = new Set(inclusionMeshes);
    let clampFlag = false;
    for (const { obj } of allMeshes) {
      obj.visible = incSet.has(obj);
    }
    for (const obj of inclusionMeshes) {
      const m = obj.material;
      if (m.uniforms?.transmissionMode) m.uniforms.transmissionMode.value = 1;
      if (m.userData?._gemInclusions?.clampFlag) clampFlag = true;
    }

    this.scene.background = null;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setRenderTarget(this.refractionRT);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);

    for (const { obj, vis } of allMeshes) {
      obj.visible = vis;
    }
    this.scene.background = prevBg;

    let srcTex = this.refractionRT.texture;
    for (let i = 0; i < this.nMips; i++) {
      const mat = this.blurMaterials[i];
      const temp = this.tempTargets[i];
      const dst = this.mipTargets[i];

      mat.uniforms.clampFlag.value = clampFlag ? 1 : 0;
      mat.uniforms.dpr.value = Math.min(this.dpr, 1.5);
      mat.uniforms.texSize.value.set(dst.width, dst.height);

      mat.uniforms.colorTexture1.value = srcTex;
      mat.uniforms.direction.value.set(1, 0);
      this.quadMesh.material = mat;
      this.renderer.setRenderTarget(temp);
      this.renderer.clear();
      this.renderer.render(this.quadScene, this.quadCam);

      mat.uniforms.colorTexture1.value = temp.texture;
      mat.uniforms.direction.value.set(0, 1);
      this.renderer.setRenderTarget(dst);
      this.renderer.clear();
      this.renderer.render(this.quadScene, this.quadCam);

      srcTex = dst.texture;
    }

    this.quadMesh.material = this.atlasMat;
    this.renderer.setRenderTarget(this.mipAtlasRT);
    this.renderer.clear();
    this.renderer.render(this.quadScene, this.quadCam);

    this.renderer.setRenderTarget(prevTarget);
    this.renderer.setClearColor(prevClearCol, prevClearAlpha);

    for (const obj of inclusionMeshes) {
      const m = obj.material;
      if (m.uniforms?.transmissionMode) m.uniforms.transmissionMode.value = 0;
      if (m.uniforms?.refractionSamplerMap) m.uniforms.refractionSamplerMap.value = this.mipAtlasRT.texture;
      if (m.uniforms?.screenSize) m.uniforms.screenSize.value.set(this.width, this.height);
    }

    return this.mipAtlasRT.texture;
  }

  dispose() {
    this.refractionRT.dispose();
    this.mipAtlasRT.dispose();
    this.mipTargets.forEach((t) => t.dispose());
    this.tempTargets.forEach((t) => t.dispose());
    this.blurMaterials.forEach((m) => m.dispose());
    this.atlasMat.dispose();
    this.quadGeo.dispose();
  }
}
