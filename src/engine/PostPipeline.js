import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutlinePass } from 'three/examples/jsm/postprocessing/OutlinePass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const SSAOShader = {
  uniforms: {
    tDepth: { value: null },
    uProjInv: { value: new THREE.Matrix4() },
    uProj: { value: new THREE.Matrix4() },
    uResolution: { value: new THREE.Vector2(640, 360) },
    uRadius: { value: 0.38 },
    uBias: { value: 0.012 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDepth;
    uniform mat4 uProjInv;
    uniform mat4 uProj;
    uniform vec2 uResolution;
    uniform float uRadius;
    uniform float uBias;
    varying vec2 vUv;

    vec3 getViewPos(vec2 uv) {
      float d = texture2D(tDepth, clamp(uv, vec2(0.001), vec2(0.999))).r;
      vec4 clip = vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
      vec4 vpos = uProjInv * clip;
      return vpos.xyz / max(abs(vpos.w), 1e-5);
    }

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      float centerDepth = texture2D(tDepth, vUv).r;
      if (centerDepth > 0.9996) {
        gl_FragColor = vec4(1.0);
        return;
      }

      vec3 origin = getViewPos(vUv);
      vec2 texel = 1.0 / max(uResolution, vec2(1.0));
      vec3 pR = getViewPos(vUv + vec2(texel.x, 0.0));
      vec3 pL = getViewPos(vUv - vec2(texel.x, 0.0));
      vec3 pU = getViewPos(vUv + vec2(0.0, texel.y));
      vec3 pD = getViewPos(vUv - vec2(0.0, texel.y));
      vec3 ddx = (abs(pR.z - origin.z) < abs(origin.z - pL.z)) ? (pR - origin) : (origin - pL);
      vec3 ddy = (abs(pU.z - origin.z) < abs(origin.z - pD.z)) ? (pU - origin) : (origin - pD);
      vec3 normal = normalize(cross(ddx, ddy));

      float randAngle = hash12(gl_FragCoord.xy) * 6.2831853;
      float sA = sin(randAngle);
      float cA = cos(randAngle);
      mat2 rot2 = mat2(cA, -sA, sA, cA);

      vec3 tangent = abs(normal.z) < 0.99 ? normalize(cross(normal, vec3(0.0, 0.0, 1.0))) : vec3(1.0, 0.0, 0.0);
      vec3 bitangent = cross(normal, tangent);

      float occ = 0.0;
      float r = clamp(uRadius * 0.22, 0.04, 0.65);

      for (int i = 0; i < 8; i++) {
        float fi = float(i);
        float a = fi * 2.3999632;
        float rad = (0.18 + 0.82 * ((fi + 0.5) / 8.0)) * r;
        vec2 h = rot2 * vec2(cos(a), sin(a));
        vec3 k = normalize(tangent * h.x + bitangent * h.y + normal * (0.25 + 0.75 * fract(fi * 0.37)));
        vec3 sampleView = origin + k * rad;

        vec4 offset = uProj * vec4(sampleView, 1.0);
        offset.xy /= max(abs(offset.w), 1e-5);
        vec2 sUv = offset.xy * 0.5 + 0.5;
        vec2 cUv = clamp(sUv, vec2(0.002), vec2(0.998));
        float inScreen = step(0.0, sUv.x) * step(sUv.x, 1.0) * step(0.0, sUv.y) * step(sUv.y, 1.0);

        float sampleDepth = texture2D(tDepth, cUv).r;
        vec3 actualView = getViewPos(cUv);
        float rangeCheck = smoothstep(0.0, 1.0, r / max(abs(origin.z - actualView.z), 1e-4));
        float isOcc = (actualView.z >= sampleView.z + uBias) ? 1.0 : 0.0;
        occ += isOcc * rangeCheck * inScreen * step(sampleDepth, 0.9996);
      }

      float ao = clamp(1.0 - (occ / 8.0) * 1.15, 0.15, 1.0);
      gl_FragColor = vec4(vec3(ao), 1.0);
    }
  `,
};

const SSAOBlurShader = {
  uniforms: {
    tInput: { value: null },
    tDepth: { value: null },
    uTexelSize: { value: new THREE.Vector2(1 / 640, 1 / 360) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tInput;
    uniform sampler2D tDepth;
    uniform vec2 uTexelSize;
    varying vec2 vUv;

    void main() {
      float centerD = texture2D(tDepth, vUv).r;
      float sum = 0.0;
      float wSum = 0.0;
      for (int x = -1; x <= 1; x++) {
        for (int y = -1; y <= 1; y++) {
          vec2 suv = clamp(vUv + vec2(float(x), float(y)) * uTexelSize * 1.4, vec2(0.002), vec2(0.998));
          float d = texture2D(tDepth, suv).r;
          float w = exp(-abs(d - centerD) * 420.0);
          sum += texture2D(tInput, suv).r * w;
          wSum += w;
        }
      }
      float ao = sum / max(wSum, 1e-4);
      gl_FragColor = vec4(vec3(ao), 1.0);
    }
  `,
};

class ScreenSpaceAOPass extends Pass {
  constructor(depthTexture, camera, width, height) {
    super();
    this.needsSwap = false;
    this.enabled = true;
    this.camera = camera;
    this.intensity = 0.25;

    const hw = Math.max(32, Math.floor(width * 0.5));
    const hh = Math.max(32, Math.floor(height * 0.5));
    const opts = {
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    };
    this.ssaoRT = new THREE.WebGLRenderTarget(hw, hh, opts);
    this.blurRT = new THREE.WebGLRenderTarget(hw, hh, opts);

    this.ssaoMat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(SSAOShader.uniforms),
      vertexShader: SSAOShader.vertexShader,
      fragmentShader: SSAOShader.fragmentShader,
      depthTest: false,
      depthWrite: false,
    });
    this.ssaoMat.uniforms.tDepth.value = depthTexture;
    this.ssaoMat.uniforms.uResolution.value.set(hw, hh);

    this.blurMat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(SSAOBlurShader.uniforms),
      vertexShader: SSAOBlurShader.vertexShader,
      fragmentShader: SSAOBlurShader.fragmentShader,
      depthTest: false,
      depthWrite: false,
    });
    this.blurMat.uniforms.tDepth.value = depthTexture;
    this.blurMat.uniforms.uTexelSize.value.set(1 / hw, 1 / hh);

    this.fsQuad = new FullScreenQuad(this.ssaoMat);
  }

  setSize(width, height) {
    const hw = Math.max(32, Math.floor(width * 0.5));
    const hh = Math.max(32, Math.floor(height * 0.5));
    this.ssaoRT.setSize(hw, hh);
    this.blurRT.setSize(hw, hh);
    this.ssaoMat.uniforms.uResolution.value.set(hw, hh);
    this.blurMat.uniforms.uTexelSize.value.set(1 / hw, 1 / hh);
  }

  render(renderer) {
    if (!this.enabled || this.intensity <= 0.001) return;
    this.ssaoMat.uniforms.uProj.value.copy(this.camera.projectionMatrix);
    this.ssaoMat.uniforms.uProjInv.value.copy(this.camera.projectionMatrixInverse);

    const prev = renderer.getRenderTarget();
    this.fsQuad.material = this.ssaoMat;
    renderer.setRenderTarget(this.ssaoRT);
    this.fsQuad.render(renderer);

    this.blurMat.uniforms.tInput.value = this.ssaoRT.texture;
    this.fsQuad.material = this.blurMat;
    renderer.setRenderTarget(this.blurRT);
    this.fsQuad.render(renderer);
    renderer.setRenderTarget(prev);
  }

  dispose() {
    this.ssaoRT.dispose();
    this.blurRT.dispose();
    this.ssaoMat.dispose();
    this.blurMat.dispose();
    this.fsQuad.dispose();
  }
}

const SSRShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    uProjInv: { value: new THREE.Matrix4() },
    uProj: { value: new THREE.Matrix4() },
    uResolution: { value: new THREE.Vector2(640, 360) },
    uPower: { value: 1.1 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform mat4 uProjInv;
    uniform mat4 uProj;
    uniform vec2 uResolution;
    uniform float uPower;
    varying vec2 vUv;

    vec3 getViewPos(vec2 uv) {
      float d = texture2D(tDepth, clamp(uv, vec2(0.001), vec2(0.999))).r;
      vec4 clip = vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
      vec4 vpos = uProjInv * clip;
      return vpos.xyz / max(abs(vpos.w), 1e-5);
    }

    void main() {
      float centerDepth = texture2D(tDepth, vUv).r;
      if (centerDepth > 0.9996) {
        gl_FragColor = vec4(0.0);
        return;
      }

      vec3 origin = getViewPos(vUv);
      vec2 texel = 1.0 / max(uResolution, vec2(1.0));
      vec3 pR = getViewPos(vUv + vec2(texel.x, 0.0));
      vec3 pL = getViewPos(vUv - vec2(texel.x, 0.0));
      vec3 pU = getViewPos(vUv + vec2(0.0, texel.y));
      vec3 pD = getViewPos(vUv - vec2(0.0, texel.y));
      vec3 ddx = (abs(pR.z - origin.z) < abs(origin.z - pL.z)) ? (pR - origin) : (origin - pL);
      vec3 ddy = (abs(pU.z - origin.z) < abs(origin.z - pD.z)) ? (pU - origin) : (origin - pD);
      vec3 normal = normalize(cross(ddx, ddy));

      vec3 viewDir = normalize(origin);
      vec3 reflDir = normalize(reflect(viewDir, normal));
      float fresnel = pow(clamp(1.0 - max(dot(-viewDir, normal), 0.0), 0.0, 1.0), max(0.5, uPower * 1.8));

      vec4 hitCol = vec4(0.0);
      float found = 0.0;
      float stepSize = 0.095;
      for (int i = 1; i <= 12; i++) {
        vec3 rayPos = origin + reflDir * (float(i) * stepSize + 0.04);
        vec4 clip = uProj * vec4(rayPos, 1.0);
        vec2 suv = (clip.xy / max(abs(clip.w), 1e-5)) * 0.5 + 0.5;
        vec2 cuv = clamp(suv, vec2(0.002), vec2(0.998));
        float inScreen = step(0.005, suv.x) * step(suv.x, 0.995) * step(0.005, suv.y) * step(suv.y, 0.995);
        float hd = texture2D(tDepth, cuv).r;
        vec3 hp = getViewPos(cuv);
        float diff = hp.z - rayPos.z;
        if (found < 0.5 && inScreen > 0.5 && hd < 0.9996 && diff > 0.0 && diff < 0.16) {
          float edgeFade = clamp(min(min(suv.x, 1.0 - suv.x), min(suv.y, 1.0 - suv.y)) * 8.0, 0.0, 1.0);
          hitCol = vec4(texture2D(tDiffuse, cuv).rgb, fresnel * edgeFade);
          found = 1.0;
        }
      }

      gl_FragColor = hitCol;
    }
  `,
};

class ScreenSpaceReflectionPass extends Pass {
  constructor(depthTexture, camera, width, height) {
    super();
    this.needsSwap = false;
    this.enabled = true;
    this.camera = camera;
    this.intensity = 1.0;

    const hw = Math.max(32, Math.floor(width * 0.5));
    const hh = Math.max(32, Math.floor(height * 0.5));
    this.ssrRT = new THREE.WebGLRenderTarget(hw, hh, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });

    this.ssrMat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(SSRShader.uniforms),
      vertexShader: SSRShader.vertexShader,
      fragmentShader: SSRShader.fragmentShader,
      depthTest: false,
      depthWrite: false,
    });
    this.ssrMat.uniforms.tDepth.value = depthTexture;
    this.ssrMat.uniforms.uResolution.value.set(hw, hh);
    this.fsQuad = new FullScreenQuad(this.ssrMat);
  }

  setSize(width, height) {
    const hw = Math.max(32, Math.floor(width * 0.5));
    const hh = Math.max(32, Math.floor(height * 0.5));
    this.ssrRT.setSize(hw, hh);
    this.ssrMat.uniforms.uResolution.value.set(hw, hh);
  }

  render(renderer, writeBuffer, readBuffer) {
    if (!this.enabled || this.intensity <= 0.001) return;
    this.ssrMat.uniforms.tDiffuse.value = readBuffer.texture;
    this.ssrMat.uniforms.uProj.value.copy(this.camera.projectionMatrix);
    this.ssrMat.uniforms.uProjInv.value.copy(this.camera.projectionMatrixInverse);

    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(this.ssrRT);
    this.fsQuad.render(renderer);
    renderer.setRenderTarget(prev);
  }

  dispose() {
    this.ssrRT.dispose();
    this.ssrMat.dispose();
    this.fsQuad.dispose();
  }
}

const CombinedPostShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    tSSAO: { value: null },
    tSSR: { value: null },
    tDiamondMask: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uToneMappingMode: { value: 4 },
    uExposure: { value: 1.0 },
    uContrast: { value: 1.1 },
    uSaturation: { value: 1.0 },
    uTonemapBackground: { value: 0 },
    uSsaoEnabled: { value: 1 },
    uSsaoIntensity: { value: 0.25 },
    uSsrEnabled: { value: 1 },
    uSsrIntensity: { value: 1.0 },
    uVignetteEnabled: { value: 0 },
    uVignettePower: { value: 0.5 },
    uVignetteColor: { value: new THREE.Color(0x000000) },
    uChromaticEnabled: { value: 0 },
    uChromaticIntensity: { value: 0.01 },
    uGrainEnabled: { value: 0 },
    uGrainIntensity: { value: 10.0 },
    uGrainMultiply: { value: 0 },
    uTime: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    #include <common>
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform sampler2D tSSAO;
    uniform sampler2D tSSR;
    uniform sampler2D tDiamondMask;
    uniform vec2 uResolution;
    uniform int uToneMappingMode;
    uniform float uExposure;
    uniform float uContrast;
    uniform float uSaturation;
    uniform int uTonemapBackground;
    uniform int uSsaoEnabled;
    uniform float uSsaoIntensity;
    uniform int uSsrEnabled;
    uniform float uSsrIntensity;
    uniform int uVignetteEnabled;
    uniform float uVignettePower;
    uniform vec3 uVignetteColor;
    uniform int uChromaticEnabled;
    uniform float uChromaticIntensity;
    uniform int uGrainEnabled;
    uniform float uGrainIntensity;
    uniform int uGrainMultiply;
    uniform float uTime;

    varying vec2 vUv;

    vec3 uncharted2Helper(vec3 x) {
      return max(((x * (0.15 * x + 0.10 * 0.50) + 0.20 * 0.02) / (x * (0.15 * x + 0.50) + 0.20 * 0.30)) - 0.02 / 0.30, vec3(0.0));
    }

    vec3 applyToneMapping(vec3 color, int mode, float exposure) {
      color *= exposure;
      if (mode == 1) {
        return clamp(color, 0.0, 1.0);
      } else if (mode == 2) {
        return color / (vec3(1.0) + color);
      } else if (mode == 3) {
        vec3 x = max(vec3(0.0), color - 0.004);
        return (x * (6.2 * x + 0.5)) / (x * (6.2 * x + 1.7) + 0.06);
      } else if (mode == 4) {
        const mat3 ACESInputMat = mat3(
          vec3(0.59719, 0.07600, 0.02840),
          vec3(0.35458, 0.90834, 0.13383),
          vec3(0.04823, 0.01566, 0.83777)
        );
        const mat3 ACESOutputMat = mat3(
          vec3( 1.60475, -0.10208, -0.00327),
          vec3(-0.53108,  1.10813, -0.07276),
          vec3(-0.07367, -0.00605,  1.07602)
        );
        vec3 v = ACESInputMat * (color / 0.6);
        vec3 a = v * (v + 0.0245786) - 0.000090537;
        vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
        return clamp(ACESOutputMat * (a / b), 0.0, 1.0);
      } else if (mode == 5) {
        return clamp(uncharted2Helper(color) / uncharted2Helper(vec3(1.0)), 0.0, 1.0);
      } else if (mode == 6) {
        vec3 v = clamp(color, 0.0, 16.0);
        return pow(v / (v + vec3(0.65)), vec3(0.95));
      }
      return clamp(color, 0.0, 1.0);
    }

    vec3 adjustContrastSaturation(vec3 color, float contrast, float saturation) {
      float lum = dot(color, vec3(0.2126, 0.7152, 0.0722));
      vec3 sat = mix(vec3(lum), color, saturation);
      return clamp((sat - 0.5) * contrast + 0.5, 0.0, 1.0);
    }

    vec3 toSRGB(vec3 c) {
      vec3 lo = c * 12.92;
      vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
      return mix(lo, hi, step(vec3(0.0031308), c));
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      float depthVal = texture2D(tDepth, vUv).r;
      bool isBg = depthVal > 0.9996;

      if (uChromaticEnabled == 1 && uChromaticIntensity > 0.0001) {
        vec2 dist = vUv - 0.5;
        vec2 off = dist * uChromaticIntensity;
        texel.r = texture2D(tDiffuse, vUv - off).r;
        texel.b = texture2D(tDiffuse, vUv + off).b;
      }

      vec3 hdrCol = texel.rgb;
      float diamondMask = texture2D(tDiamondMask, vUv).r;
      bool isDiamond = diamondMask > 0.45;
      if (!isBg && !isDiamond && uSsrEnabled == 1 && uSsrIntensity > 0.001) {
        vec4 ssrSample = texture2D(tSSR, vUv);
        hdrCol = mix(hdrCol, max(hdrCol, ssrSample.rgb), clamp(ssrSample.a * uSsrIntensity * 0.26, 0.0, 0.34));
      }
      if (!isBg && !isDiamond && uSsaoEnabled == 1 && uSsaoIntensity > 0.001) {
        float ao = texture2D(tSSAO, vUv).r;
        hdrCol *= mix(1.0, ao, clamp(uSsaoIntensity * 1.65, 0.0, 0.85));
      }

      vec3 col = hdrCol;
      if (!isBg || uTonemapBackground == 1) {
        col = applyToneMapping(hdrCol, uToneMappingMode, uExposure);
        col = adjustContrastSaturation(col, uContrast, uSaturation);
      }

      if (uVignetteEnabled == 1) {
        vec2 uv = vUv * (1.0 - vUv);
        float vig = uv.x * uv.y * 16.0;
        vig = pow(abs(vig), uVignettePower);
        col = mix(col, uVignetteColor, 1.0 - vig);
      }

      if (uGrainEnabled == 1) {
        float x = (vUv.x + 4.0) * (vUv.y + 4.0) * (10.0 + fract(uTime) * 5.0);
        float g = (mod((mod(x, 13.0) + 1.0) * (mod(x, 123.0) + 1.0), 0.01) - 0.005) * uGrainIntensity;
        if (uGrainMultiply == 1) col *= (1.0 - g);
        else col += g;
      }

      col = toSRGB(clamp(col, 0.0, 1.0));
      gl_FragColor = vec4(col, texel.a);
    }
  `,
};

export class PostPipeline {
  constructor(renderer, scene, camera, width, height) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;

    this.state = {
      tonemap: { enabled: true, mode: 4, exposure: 1.0, contrast: 1.1, saturation: 1.0, tonemapBackground: false },
      bloom: { enabled: true, threshold: 2.0, softThreshold: 0.5, intensity: 0.2, radius: 0.6 },
      ssao: { enabled: true, intensity: 0.25, radius: 1.0, bias: 0.001 },
      ssr: { enabled: true, intensity: 1.0, power: 1.1, stepCount: 16 },
      taa: { enabled: false, feedBackX: 0.88, feedBackY: 0.97 },
      progressive: { enabled: true, maxFrameCount: 36, jitter: true },
      vignette: { enabled: false, power: 0.5, color: '#000000' },
      chromaticAberration: { enabled: false, intensity: 0.01 },
      filmicGrain: { enabled: false, intensity: 10, multiply: false },
    };

    const maskW = Math.max(64, Math.floor(width * 0.5));
    const maskH = Math.max(64, Math.floor(height * 0.5));
    this.diamondMaskRT = new THREE.WebGLRenderTarget(maskW, maskH, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
      generateMipmaps: false,
    });
    this._diamondMaskWhite = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    this._diamondMaskBlack = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide });
    this._clearMaskCol = new THREE.Color(0x000000);
    this._savedMaskCol = new THREE.Color();

    const depthTexture = new THREE.DepthTexture(Math.max(1, width), Math.max(1, height));
    depthTexture.type = THREE.UnsignedIntType;

    this.sceneRT = new THREE.WebGLRenderTarget(Math.max(1, width), Math.max(1, height), {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthTexture,
    });
    this.colorRT = new THREE.WebGLRenderTarget(Math.max(1, width), Math.max(1, height), {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });
    this.depthTexture = depthTexture;

    this.composer = new EffectComposer(renderer, this.sceneRT);
    this.composer.renderTarget2.depthTexture = null;
    this.composer.renderTarget2.dispose();
    this.composer.renderTarget2 = this.colorRT;
    this.composer.readBuffer = this.sceneRT;
    this.composer.writeBuffer = this.colorRT;

    this.renderPass = new RenderPass(scene, camera);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, width), Math.max(1, height)),
      this.state.bloom.intensity,
      this.state.bloom.radius,
      this.state.bloom.threshold
    );

    this.outlinePass = new OutlinePass(
      new THREE.Vector2(Math.max(1, width), Math.max(1, height)),
      scene,
      camera
    );
    this.outlinePass.visibleEdgeColor.set('#b48a3e');
    this.outlinePass.hiddenEdgeColor.set('#b48a3e');
    this.outlinePass.edgeStrength = 2.6;
    this.outlinePass.edgeGlow = 0.0;
    this.outlinePass.edgeThickness = 1.2;
    this.outlinePass.pulsePeriod = 0;
    this.outlinePass.enabled = false;

    this.ssaoPass = new ScreenSpaceAOPass(depthTexture, camera, width, height);
    this.ssrPass = new ScreenSpaceReflectionPass(depthTexture, camera, width, height);

    this.combinedPass = new ShaderPass(CombinedPostShader);
    this.combinedPass.uniforms.tDepth.value = depthTexture;
    this.combinedPass.uniforms.tSSAO.value = this.ssaoPass.blurRT.texture;
    this.combinedPass.uniforms.tSSR.value = this.ssrPass.ssrRT.texture;
    this.combinedPass.uniforms.tDiamondMask.value = this.diamondMaskRT.texture;
    this.smaaPass = new SMAAPass(Math.max(1, width), Math.max(1, height));

    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.outlinePass);
    this.composer.addPass(this.ssaoPass);
    this.composer.addPass(this.ssrPass);
    this.composer.addPass(this.combinedPass);
    this.composer.addPass(this.smaaPass);

    this.syncUniforms();
  }

  setSelectedObjects(objects = []) {
    const list = (Array.isArray(objects) ? objects : []).filter((o) => o?.isObject3D);
    this.outlinePass.selectedObjects = list;
    this.outlinePass.enabled = list.length > 0;
  }

  setSize(width, height, dpr = 1) {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    this.outlinePass.setSize(w, h);
    this.ssaoPass.setSize(w * dpr, h * dpr);
    this.ssrPass.setSize(w * dpr, h * dpr);
    this.diamondMaskRT.setSize(Math.max(64, Math.floor((w * dpr) * 0.5)), Math.max(64, Math.floor((h * dpr) * 0.5)));
    this.combinedPass.uniforms.uResolution.value.set(w * dpr, h * dpr);
    this.smaaPass?.setSize(Math.max(1, Math.floor(w * dpr)), Math.max(1, Math.floor(h * dpr)));
  }

  syncUniforms() {
    const s = this.state;
    this.bloomPass.enabled = s.bloom.enabled;
    this.bloomPass.strength = s.bloom.intensity;
    this.bloomPass.radius = s.bloom.radius;
    this.bloomPass.threshold = s.bloom.threshold;

    this.ssaoPass.enabled = Boolean(s.ssao.enabled);
    this.ssaoPass.intensity = s.ssao.intensity ?? 0.25;
    this.ssaoPass.ssaoMat.uniforms.uRadius.value = Math.max(0.1, Number(s.ssao.radius ?? 1.0));
    this.ssaoPass.ssaoMat.uniforms.uBias.value = Math.max(0.002, Number(s.ssao.bias ?? 0.012));

    this.ssrPass.enabled = Boolean(s.ssr.enabled);
    this.ssrPass.intensity = s.ssr.intensity ?? 1.0;
    this.ssrPass.ssrMat.uniforms.uPower.value = Math.max(0.4, Number(s.ssr.power ?? 1.1));

    const u = this.combinedPass.uniforms;
    u.uToneMappingMode.value = s.tonemap.enabled ? s.tonemap.mode : 0;
    u.uExposure.value = s.tonemap.exposure;
    u.uContrast.value = s.tonemap.contrast;
    u.uSaturation.value = s.tonemap.saturation;
    u.uTonemapBackground.value = s.tonemap.tonemapBackground ? 1 : 0;
    u.uSsaoEnabled.value = s.ssao.enabled ? 1 : 0;
    u.uSsaoIntensity.value = s.ssao.intensity ?? 0.25;
    u.uSsrEnabled.value = s.ssr.enabled ? 1 : 0;
    u.uSsrIntensity.value = s.ssr.intensity ?? 1.0;
    u.uVignetteEnabled.value = s.vignette.enabled ? 1 : 0;
    u.uVignettePower.value = s.vignette.power;
    u.uVignetteColor.value.set(s.vignette.color);
    u.uChromaticEnabled.value = s.chromaticAberration.enabled ? 1 : 0;
    u.uChromaticIntensity.value = s.chromaticAberration.intensity;
    u.uGrainEnabled.value = s.filmicGrain.enabled ? 1 : 0;
    u.uGrainIntensity.value = s.filmicGrain.intensity;
    u.uGrainMultiply.value = s.filmicGrain.multiply ? 1 : 0;
  }

  renderDiamondMask() {
    if (!this.state.ssao.enabled && !this.state.ssr.enabled) return;
    const saved = [];
    const root = this.scene?.modelRoot || this.scene;
    root.traverse((obj) => {
      if (!obj.isMesh || !obj.visible || obj.userData?.isGroundMesh || obj.name === 'Ground Plane') return;
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      saved.push([obj, obj.material]);
      obj.material = mat?.isDiamondMaterial ? this._diamondMaskWhite : this._diamondMaskBlack;
    });
    if (saved.length === 0) return;

    const prevBg = this.scene.background;
    const prevTarget = this.renderer.getRenderTarget();
    const prevAlpha = this.renderer.getClearAlpha();
    this.renderer.getClearColor(this._savedMaskCol);
    try {
      this.scene.background = null;
      this.renderer.setRenderTarget(this.diamondMaskRT);
      this.renderer.setClearColor(this._clearMaskCol, 0);
      this.renderer.clear(true, true, false);
      this.renderer.render(this.scene, this.camera);
    } finally {
      for (let i = 0; i < saved.length; i++) {
        saved[i][0].material = saved[i][1];
      }
      this.scene.background = prevBg;
      this.renderer.setRenderTarget(prevTarget);
      this.renderer.setClearColor(this._savedMaskCol, prevAlpha);
    }
  }

  render(dt) {
    this.renderDiamondMask();
    this.composer.readBuffer = this.sceneRT;
    this.composer.writeBuffer = this.colorRT;
    this.combinedPass.uniforms.uTime.value += dt;
    this.composer.render(dt);
  }

  dispose() {
    this.diamondMaskRT?.dispose?.();
    this._diamondMaskWhite?.dispose?.();
    this._diamondMaskBlack?.dispose?.();
    this.sceneRT?.dispose?.();
    this.colorRT?.dispose?.();
    this.depthTexture?.dispose?.();
    this.ssaoPass?.dispose?.();
    this.ssrPass?.dispose?.();
    this.outlinePass?.dispose?.();
    this.composer.dispose();
  }
}
