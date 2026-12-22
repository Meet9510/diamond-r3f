import * as THREE from 'three';

/**
 * Pure Three.js Ground Shadow Baker & Planar Reflector matching WebGi `GroundPlugin`:
 * - Progressive stochastic soft shadow accumulation (`RGBADepthPacking` + ping-pong RTs)
 * - `groundBlendMode`: 'infinity' | 'pool' | 'plane'
 * - Optional planar mirror reflection (`groundReflection`) + `softContactShadow` + `floorMatte`
 */
export class StudioGround {
  constructor(renderer, scene) {
    this.renderer = renderer;
    this.scene = scene;

    this.config = {
      visible: true,
      size: 26,
      yOffset: 0.002,
      bakedShadows: true,
      groundReflection: false,
      physicalReflections: false,
      tonemapGround: true,
      limitCameraAboveGround: false,
      groundMapMode: 'aoMap', // 'aoMap' | 'map' | 'alphaMap'
      groundBlendMode: 'infinity', // 'infinity' | 'pool' | 'plane'
      alphaVignette: true,
      autoFrustumSize: true,
      maxFrameNumber: 120,
      smoothShadow: true,
      direction: new THREE.Vector3(0.22, 0.96, 0.22).normalize(),
      spread: 0.68,
      focus: 0.72,
      distanceScale: 20,
      frustumSize: 6.5,
      shadowRadius: 8,
      shadowIntensity: 0.78,
      softContactShadow: true,
      floorMatte: 0,
      stageTint: '#111827',
      color: '#ffffff',
      roughness: 1.0,
      metalness: 0.0,
      reflectivity: 0.5,
      aoMapIntensity: 0.62,
      opacity: 1.0,
    };

    this.frameNumber = 0;
    this.modelMinY = -1;
    this.modelCenter = new THREE.Vector3(0, 0, 0);
    this.modelExtent = new THREE.Vector3(2.2, 2.2, 2.2);
    this.draggingTransform = false;

    const rtOpts = {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: false,
      stencilBuffer: false,
    };
    this.bakeRT0 = new THREE.WebGLRenderTarget(1024, 1024, rtOpts);
    this.bakeRT1 = new THREE.WebGLRenderTarget(1024, 1024, rtOpts);
    this.currentBakeIdx = 0;

    this.reflectorRT = new THREE.WebGLRenderTarget(512, 512, {
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
      generateMipmaps: true,
    });
    this.reflectorCam = new THREE.PerspectiveCamera();
    this.textureMatrix = new THREE.Matrix4();

    this.bakerLight = new THREE.DirectionalLight(0xffffff, 2.0);
    this.bakerLight.shadow.mapSize.set(1024, 1024);
    this.bakerLight.shadow.camera.near = 0.5;
    this.bakerLight.shadow.camera.far = 60;
    this.setShadowFrustum(9.5);

    this.bakeScene = new THREE.Scene();
    this.bakerGeo = new THREE.PlaneGeometry(8, 8, 1, 1);
    this.bakerMat = new THREE.ShaderMaterial({
      uniforms: {
        tLastShadow: { value: null },
        uOpacity: { value: 1.0 },
        uLightShadowMatrix: { value: new THREE.Matrix4() },
        uShadowMap: { value: null },
        uShadowMapSize: { value: new THREE.Vector2(1024, 1024) },
        uBias: { value: 0.00025 },
        uRadius: { value: 2.2 },
      },
      vertexShader: /* glsl */ `
        uniform mat4 uLightShadowMatrix;
        varying vec2 vUv;
        varying vec4 vShadowCoord;
        void main() {
          vUv = uv;
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vShadowCoord = uLightShadowMatrix * worldPos;
          gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        #include <packing>
        uniform sampler2D tLastShadow;
        uniform sampler2D uShadowMap;
        uniform vec2 uShadowMapSize;
        uniform float uOpacity;
        uniform float uBias;
        uniform float uRadius;
        varying vec2 vUv;
        varying vec4 vShadowCoord;

        float rand(vec2 co) {
          return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
        }

        float sampleShadowPCF(vec4 sc) {
          vec3 proj = sc.xyz / sc.w;
          proj = proj * 0.5 + 0.5;
          float inBounds = step(0.0, proj.x) * step(proj.x, 1.0) * step(0.0, proj.y) * step(proj.y, 1.0) * step(proj.z, 1.0);
          vec2 clampedUv = clamp(proj.xy, vec2(0.0), vec2(1.0));
          float curDepth = proj.z - uBias;
          vec2 texel = vec2(1.0) / uShadowMapSize;
          float shadow = 0.0;
          shadow += (curDepth <= unpackRGBAToDepth(texture2D(uShadowMap, clampedUv + vec2(-1.0, -1.0) * texel * uRadius))) ? 1.0 : 0.0;
          shadow += (curDepth <= unpackRGBAToDepth(texture2D(uShadowMap, clampedUv + vec2( 0.0, -1.0) * texel * uRadius))) ? 1.0 : 0.0;
          shadow += (curDepth <= unpackRGBAToDepth(texture2D(uShadowMap, clampedUv + vec2( 1.0, -1.0) * texel * uRadius))) ? 1.0 : 0.0;
          shadow += (curDepth <= unpackRGBAToDepth(texture2D(uShadowMap, clampedUv + vec2(-1.0,  0.0) * texel * uRadius))) ? 1.0 : 0.0;
          shadow += (curDepth <= unpackRGBAToDepth(texture2D(uShadowMap, clampedUv))) ? 1.0 : 0.0;
          shadow += (curDepth <= unpackRGBAToDepth(texture2D(uShadowMap, clampedUv + vec2( 1.0,  0.0) * texel * uRadius))) ? 1.0 : 0.0;
          shadow += (curDepth <= unpackRGBAToDepth(texture2D(uShadowMap, clampedUv + vec2(-1.0,  1.0) * texel * uRadius))) ? 1.0 : 0.0;
          shadow += (curDepth <= unpackRGBAToDepth(texture2D(uShadowMap, clampedUv + vec2( 0.0,  1.0) * texel * uRadius))) ? 1.0 : 0.0;
          shadow += (curDepth <= unpackRGBAToDepth(texture2D(uShadowMap, clampedUv + vec2( 1.0,  1.0) * texel * uRadius))) ? 1.0 : 0.0;
          return mix(1.0, shadow / 9.0, inBounds);
        }

        void main() {
          float s = sampleShadowPCF(vShadowCoord);
          s = clamp(s + mix(-1.0 / 512.0, 1.0 / 512.0, rand(gl_FragCoord.xy)), 0.0, 1.0);
          float last = unpackRGBAToDepth(texture2D(tLastShadow, vUv));
          float blended = mix(last, s, clamp(uOpacity, 0.0, 1.0));
          gl_FragColor = packDepthToRGBA(blended);
        }
      `,
      depthTest: false,
      depthWrite: false,
    });
    this.bakerMesh = new THREE.Mesh(this.bakerGeo, this.bakerMat);
    this.bakerMesh.rotation.x = -Math.PI / 2;
    this.bakeScene.add(this.bakerMesh);

    this.shadowDepthRT = new THREE.WebGLRenderTarget(1024, 1024, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
    });
    this.depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });

    this.groundGeo = new THREE.PlaneGeometry(8, 8, 1, 1);
    this.groundMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      uniforms: {
        uColor: { value: new THREE.Color('#0f172a') },
        uStageTint: { value: new THREE.Color('#111827') },
        uShadowTex: { value: this.bakeRT0.texture },
        uReflectTex: { value: this.reflectorRT.texture },
        uReflectMatrix: { value: this.textureMatrix },
        uGroundReflection: { value: 0 },
        uAlphaVignette: { value: 1 },
        uGroundMapMode: { value: 2 }, // 0: aoMap, 1: map, 2: alphaMap
        uBlendMode: { value: 0 }, // 0: infinity, 1: pool, 2: plane
        uGroundSize: { value: 26 },
        uAoIntensity: { value: 0.62 },
        uRoughness: { value: 1.0 },
        uMetalness: { value: 0.0 },
        uReflectivity: { value: 0.5 },
        uOpacity: { value: 1.0 },
        uBakedShadows: { value: 1 },
        uHasBake: { value: 0 },
        uSoftContact: { value: 0 },
        uFloorMatte: { value: 0 },
      },
      vertexShader: /* glsl */ `
        uniform mat4 uReflectMatrix;
        varying vec2 vUv;
        varying vec4 vRefUv;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vRefUv = uReflectMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        #include <packing>
        uniform vec3 uColor;
        uniform vec3 uStageTint;
        uniform sampler2D uShadowTex;
        uniform sampler2D uReflectTex;
        uniform int uGroundReflection;
        uniform int uAlphaVignette;
        uniform int uGroundMapMode;
        uniform int uBlendMode;
        uniform float uGroundSize;
        uniform float uAoIntensity;
        uniform float uRoughness;
        uniform float uMetalness;
        uniform float uReflectivity;
        uniform float uOpacity;
        uniform int uBakedShadows;
        uniform int uHasBake;
        uniform int uSoftContact;
        uniform float uFloorMatte;

        varying vec2 vUv;
        varying vec4 vRefUv;
        varying vec3 vWorldPos;

        float sampleShadowFiltered(vec2 uv) {
          vec2 texel = vec2(1.0 / 1024.0) * 2.4;
          float c  = unpackRGBAToDepth(texture2D(uShadowTex, uv));
          float s1 = unpackRGBAToDepth(texture2D(uShadowTex, uv + vec2( texel.x,  0.0)));
          float s2 = unpackRGBAToDepth(texture2D(uShadowTex, uv + vec2(-texel.x,  0.0)));
          float s3 = unpackRGBAToDepth(texture2D(uShadowTex, uv + vec2( 0.0,  texel.y)));
          float s4 = unpackRGBAToDepth(texture2D(uShadowTex, uv + vec2( 0.0, -texel.y)));
          return (c * 2.0 + s1 + s2 + s3 + s4) / 6.0;
        }

        // WebGi Reflector2_GU 16-tap rotated Poisson disk mirror reflection
        vec4 sampleReflectionPoisson16(vec2 ruv, float blurRadius) {
          vec2 cUv = clamp(ruv, vec2(0.002), vec2(0.998));
          float a = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831853;
          float ca = cos(a);
          float sa = sin(a);
          mat2 rot = mat2(ca, -sa, sa, ca);
          float r = max(blurRadius, 0.0005);
          vec4 acc = vec4(0.0);
          acc += texture2D(uReflectTex, clamp(cUv + (rot * vec2(-0.94201624, -0.39906216)) * r, vec2(0.002), vec2(0.998)));
          acc += texture2D(uReflectTex, clamp(cUv + (rot * vec2( 0.94558609, -0.76890725)) * r, vec2(0.002), vec2(0.998)));
          acc += texture2D(uReflectTex, clamp(cUv + (rot * vec2(-0.09418410, -0.92938870)) * r, vec2(0.002), vec2(0.998)));
          acc += texture2D(uReflectTex, clamp(cUv + (rot * vec2( 0.34495938,  0.29387760)) * r, vec2(0.002), vec2(0.998)));
          acc += texture2D(uReflectTex, clamp(cUv + (rot * vec2(-0.91588581,  0.45771432)) * r, vec2(0.002), vec2(0.998)));
          acc += texture2D(uReflectTex, clamp(cUv + (rot * vec2(-0.81544232, -0.87912464)) * r, vec2(0.002), vec2(0.998)));
          acc += texture2D(uReflectTex, clamp(cUv + (rot * vec2(-0.38277543,  0.27676845)) * r, vec2(0.002), vec2(0.998)));
          acc += texture2D(uReflectTex, clamp(cUv + (rot * vec2( 0.97484398,  0.75648379)) * r, vec2(0.002), vec2(0.998)));
          acc += texture2D(uReflectTex, clamp(cUv + (rot * vec2( 0.44323325, -0.97511554)) * r, vec2(0.002), vec2(0.998)));
          acc += texture2D(uReflectTex, clamp(cUv + (rot * vec2( 0.53742981, -0.47373420)) * r, vec2(0.002), vec2(0.998)));
          acc += texture2D(uReflectTex, clamp(cUv + (rot * vec2(-0.26496911, -0.41893023)) * r, vec2(0.002), vec2(0.998)));
          acc += texture2D(uReflectTex, clamp(cUv + (rot * vec2( 0.79197514,  0.19090188)) * r, vec2(0.002), vec2(0.998)));
          acc += texture2D(uReflectTex, clamp(cUv + (rot * vec2(-0.24188840,  0.99706507)) * r, vec2(0.002), vec2(0.998)));
          acc += texture2D(uReflectTex, clamp(cUv + (rot * vec2(-0.81409955,  0.91437590)) * r, vec2(0.002), vec2(0.998)));
          acc += texture2D(uReflectTex, clamp(cUv + (rot * vec2( 0.19984126,  0.78641367)) * r, vec2(0.002), vec2(0.998)));
          acc += texture2D(uReflectTex, clamp(cUv + (rot * vec2( 0.14383161, -0.14100790)) * r, vec2(0.002), vec2(0.998)));
          return acc / 16.0;
        }

        void main() {
          float shadowRaw = sampleShadowFiltered(vUv);
          float shadow = (uBakedShadows == 1 && uHasBake == 1) ? shadowRaw : 1.0;

          vec2 pWorld = (vUv - vec2(0.5)) * max(4.0, uGroundSize);
          float wDist = length(pWorld);

          // Rounded XY studio cyclorama feathering (matches WebGi alphaVignetteAxis: 'xy')
          vec2 dXY = abs(vUv - vec2(0.5)) * 2.0;
          float edgeX = smoothstep(0.42, 0.96, dXY.x);
          float edgeY = smoothstep(0.42, 0.94, dXY.y);
          float vigXY = clamp(1.0 - max(edgeX, edgeY), 0.0, 1.0);
          float vigRad = pow(clamp(1.0 - smoothstep(0.36, 0.97, length(dXY) * 0.80), 0.0, 1.0), 1.35);
          float cycloramaMask = pow(mix(vigXY, min(vigXY, vigRad), 0.35), 1.25);

          vec3 baseCol = uColor;
          float alpha = uOpacity;

          if (uGroundMapMode == 0 && uGroundReflection == 0) {
            // Flagship luminous jewelry tabletop (HDR studio key lift + crisp dark contact shadow)
            float surfaceLum = dot(uColor, vec3(0.299, 0.587, 0.114));
            if (surfaceLum > 0.65) {
              float centerGlow = clamp(1.0 - smoothstep(0.0, 0.95, length(dXY)), 0.0, 1.0);
              baseCol = uColor * (1.24 + 0.24 * centerGlow);
            }
            float occ = clamp((1.0 - shadow) * clamp(uAoIntensity * 1.22, 0.0, 1.4), 0.0, 0.96);
            float deepContact = smoothstep(0.34, 0.03, shadow);
            occ = clamp(occ + deepContact * clamp(uAoIntensity * 0.28, 0.0, 0.35), 0.0, 0.988);
            baseCol *= (1.0 - occ);
          } else if (uGroundReflection == 0) {
            float shadowCurve = mix(shadow, pow(shadow, 1.15), 0.55);
            float occ = clamp((1.0 - shadowCurve) * uAoIntensity, 0.0, 1.0);
            float deepContact = smoothstep(0.30, 0.02, shadow);
            occ = clamp(occ + deepContact * 0.16 * uAoIntensity, 0.0, 0.96);
            alpha *= occ;
          } else {
            alpha = 0.0;
          }

          vec2 ruv = vRefUv.xy / max(abs(vRefUv.w), 1e-5);
          vec4 refCol = sampleReflectionPoisson16(ruv, uRoughness * 0.015);
          float inMirror = step(0.0, ruv.x) * step(ruv.x, 1.0) * step(0.0, ruv.y) * step(ruv.y, 1.0) * step(0.001, vRefUv.w);
          if (uGroundReflection == 1) {
            float reflWeight = clamp((1.0 - uRoughness * 0.85) * (0.30 + 0.45 * uMetalness) * uReflectivity * max(uOpacity, 0.25), 0.0, 0.85) * inMirror;
            baseCol = mix(baseCol, refCol.rgb, clamp(refCol.a, 0.0, 1.0));
            alpha = max(alpha, refCol.a * reflWeight);
          }

          if (uSoftContact == 1 && uBlendMode < 2) {
            float contactRadius = uGroundMapMode == 0 ? 0.82 : 1.15;
            float contactPool = pow(clamp(1.0 - smoothstep(0.0, contactRadius, wDist), 0.0, 1.0), 3.6);
            float contactAlpha = contactPool * (uGroundMapMode == 0 ? 0.22 : 0.28);
            float refKeep = clamp(alpha * 1.35, 0.0, 1.0);
            baseCol = mix(baseCol, vec3(0.015, 0.018, 0.024), contactPool * (uGroundMapMode == 0 ? 0.48 : 0.72) * (1.0 - refKeep * 0.5));
            alpha = max(alpha, contactAlpha);
          }

          if (uAlphaVignette == 1) {
            if (uBlendMode == 0) {
              float infFade = uGroundMapMode == 0
                ? cycloramaMask
                : pow(clamp(1.0 - smoothstep(2.4, 9.6, wDist), 0.0, 1.0), 1.85);
              alpha *= infFade;
            } else if (uBlendMode == 1) {
              float poolFade = pow(clamp(1.0 - smoothstep(1.35, 3.55, wDist), 0.0, 1.0), 1.75);
              alpha *= min(poolFade, cycloramaMask);
            }
          } else if (uBlendMode == 0) {
            alpha *= pow(clamp(1.0 - smoothstep(2.4, 9.6, wDist), 0.0, 1.0), 1.85);
          } else if (uBlendMode == 1) {
            alpha *= pow(clamp(1.0 - smoothstep(1.35, 3.55, wDist), 0.0, 1.0), 1.75);
          }

          if (uFloorMatte > 0.01) {
            float fg1 = fract(sin(dot(floor(pWorld * 145.0), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
            float fg2 = fract(sin(dot(floor(pWorld * 58.0), vec2(93.9898, 67.345))) * 24634.6345) - 0.5;
            float grain = (fg1 * 0.65 + fg2 * 0.35) * 0.08 * uFloorMatte;
            float matteReach = uBlendMode == 2 ? 1.0
              : (uBlendMode == 1 ? pow(clamp(1.0 - smoothstep(1.35, 3.55, wDist), 0.0, 1.0), 1.4)
                                 : pow(clamp(1.0 - smoothstep(1.6, 7.2, wDist), 0.0, 1.0), 1.55));
            if (alpha > 0.004) {
              baseCol = clamp(baseCol + vec3(grain), 0.0, 1.0);
            } else {
              baseCol = clamp(uStageTint + vec3(grain * 1.4), 0.0, 1.0);
              alpha = max(alpha, matteReach * abs(grain) * 1.25);
            }
          }

          if (alpha < 0.002) discard;
          gl_FragColor = vec4(baseCol, alpha);
        }
      `,
    });

    this.mesh = new THREE.Mesh(this.groundGeo, this.groundMat);
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.name = 'Ground Plane';
    this.mesh.userData.isGroundMesh = true;
    this.mesh.userData.userSelectable = false;
    this.mesh.userData.allowPicking = false;
    this.mesh.raycast = () => {};
    this.mesh.renderOrder = -1;
    this.scene.add(this.mesh);

    this.clearBake();
  }

  setShadowFrustum(frustumSize = 9.5) {
    const half = frustumSize / 2;
    const cam = this.bakerLight.shadow.camera;
    cam.left = -half;
    cam.right = half;
    cam.top = half;
    cam.bottom = -half;
    cam.updateProjectionMatrix();
  }

  setSize(size) {
    this.config.size = size;
    const scale = Math.max(2, Number(size) || 26) / 8;
    this.mesh.scale.set(scale, scale, 1);
    this.bakerMesh.scale.set(scale, scale, 1);
    this.groundMat.uniforms.uGroundSize.value = Math.max(4, Number(size) || 26);
  }

  setYPosition(modelMinY, bounds = null) {
    this.modelMinY = modelMinY;
    const y = modelMinY - Math.max(0.002, Math.abs(this.config.yOffset ?? 0.002));
    this.mesh.position.y = y;
    this.bakerMesh.position.y = y;
    if (bounds && !bounds.isEmpty()) {
      bounds.getCenter(this.modelCenter);
      bounds.getSize(this.modelExtent);
      if (this.config.autoFrustumSize) {
        const horizSpan = Math.max(this.modelExtent.x, this.modelExtent.z, 1.2);
        const autoFs = Math.max(
          4.0,
          Math.min(13.5, horizSpan * (1.75 + (this.config.spread ?? 0.32) * 1.1) + this.modelExtent.y * 0.45)
        );
        if (Math.abs((this.config.frustumSize || 6.5) - autoFs) > 0.12) {
          this.config.frustumSize = autoFs;
          this.setShadowFrustum(autoFs);
        }
      }
    }
  }

  setReflectorResolution(size = 512) {
    const s = Math.max(128, Math.round(size));
    if (this.reflectorRT.width !== s || this.reflectorRT.height !== s) {
      this.reflectorRT.setSize(s, s);
    }
  }

  clearBake() {
    this.frameNumber = 0;
    this.groundMat.uniforms.uHasBake.value = 0;
    const prev = this.renderer.getRenderTarget();
    const prevCol = this.renderer.getClearColor(new THREE.Color());
    const prevA = this.renderer.getClearAlpha();
    this.renderer.setClearColor(0xffffff, 1);
    for (const rt of [this.bakeRT0, this.bakeRT1]) {
      this.renderer.setRenderTarget(rt);
      this.renderer.clear();
    }
    this.renderer.setRenderTarget(prev);
    this.renderer.setClearColor(prevCol, prevA);
  }

  resetBake() {
    this.clearBake();
  }

  syncUniforms() {
    this.mesh.visible = Boolean(this.config.visible);
    const u = this.groundMat.uniforms;
    u.uColor.value.set(this.config.color || '#0f172a');
    u.uStageTint.value.set(this.config.stageTint || '#111827');
    u.uGroundReflection.value = this.config.groundReflection ? 1 : 0;
    u.uAlphaVignette.value = this.config.alphaVignette ? 1 : 0;
    u.uGroundMapMode.value = this.config.groundMapMode === 'map' ? 1 : this.config.groundMapMode === 'alphaMap' ? 2 : 0;
    u.uBlendMode.value = this.config.groundBlendMode === 'plane' ? 2 : this.config.groundBlendMode === 'pool' ? 1 : 0;
    u.uGroundSize.value = Math.max(4, Number(this.config.size || 26));
    u.uAoIntensity.value = this.config.shadowIntensity ?? this.config.aoMapIntensity ?? 0.62;
    u.uRoughness.value = this.config.roughness ?? 1.0;
    u.uMetalness.value = this.config.metalness ?? 0.0;
    u.uReflectivity.value = this.config.reflectivity ?? 0.5;
    u.uOpacity.value = this.config.opacity ?? 1.0;
    u.uBakedShadows.value = this.config.bakedShadows && !this.config.groundReflection ? 1 : 0;
    u.uSoftContact.value = this.config.softContactShadow ? 1 : 0;
    u.uFloorMatte.value = this.config.floorMatte ?? 0;
  }

  bakeStep(modelRoot, batchCount = 1) {
    if (!this.config.visible || !this.config.bakedShadows || this.config.groundReflection || !modelRoot || this.draggingTransform) {
      return false;
    }
    const maxF = Math.max(4, this.config.maxFrameNumber || 96);
    if (this.frameNumber >= maxF) return false;

    const prevTarget = this.renderer.getRenderTarget();
    const prevOverride = this.scene.overrideMaterial;
    const prevClearColor = this.renderer.getClearColor(new THREE.Color());
    const prevClearAlpha = this.renderer.getClearAlpha();
    const prevGroundVis = this.mesh.visible;

    this.mesh.visible = false;
    const dist = Math.max(6, this.config.distanceScale || 20);
    const spread = Math.max(0.01, this.config.spread ?? 0.32);
    const baseDir = this.config.direction.clone().normalize();

    const upRef = Math.abs(baseDir.y) < 0.99 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const tangent = new THREE.Vector3().crossVectors(upRef, baseDir).normalize();
    const bitangent = new THREE.Vector3().crossVectors(baseDir, tangent).normalize();

    for (let b = 0; b < batchCount && this.frameNumber < maxF; b++) {
      this.frameNumber++;

      const a = ((this.frameNumber * 0.61803398875) % 1) * Math.PI * 2;
      const r = Math.sqrt((this.frameNumber % maxF) / maxF) * spread * (1.0 - 0.35 * (this.config.focus ?? 0.65));
      const jitterDir = baseDir
        .clone()
        .addScaledVector(tangent, Math.cos(a) * r)
        .addScaledVector(bitangent, Math.sin(a) * r)
        .normalize();

      this.bakerLight.position.copy(jitterDir).multiplyScalar(dist);
      this.bakerLight.position.x += this.modelCenter.x;
      this.bakerLight.position.y += this.modelMinY + Math.max(0.35, this.modelExtent.y * 0.38);
      this.bakerLight.position.z += this.modelCenter.z;
      this.bakerLight.target.position.set(
        this.modelCenter.x,
        this.modelMinY + Math.max(0.25, this.modelExtent.y * 0.30),
        this.modelCenter.z
      );
      this.bakerLight.target.updateMatrixWorld();
      this.bakerLight.updateMatrixWorld();

      const cam = this.bakerLight.shadow.camera;
      cam.position.copy(this.bakerLight.position);
      cam.lookAt(this.bakerLight.target.position);
      cam.updateMatrixWorld();
      cam.updateProjectionMatrix();

      this.scene.overrideMaterial = this.depthMat;
      const prevBg = this.scene.background;
      this.scene.background = null;
      this.renderer.setClearColor(0xffffff, 1);
      this.renderer.setRenderTarget(this.shadowDepthRT);
      this.renderer.clear();
      this.renderer.render(this.scene, cam);
      this.scene.overrideMaterial = prevOverride;
      this.scene.background = prevBg;

      const srcRT = this.currentBakeIdx === 0 ? this.bakeRT0 : this.bakeRT1;
      const dstRT = this.currentBakeIdx === 0 ? this.bakeRT1 : this.bakeRT0;

      const lightVP = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      this.bakerMat.uniforms.uLightShadowMatrix.value.copy(lightVP);
      this.bakerMat.uniforms.uShadowMap.value = this.shadowDepthRT.texture;
      this.bakerMat.uniforms.tLastShadow.value = srcRT.texture;
      this.bakerMat.uniforms.uOpacity.value = Math.max(1 / maxF, 1 / this.frameNumber);
      this.bakerMat.uniforms.uRadius.value = Math.max(0.5, (this.config.shadowRadius || 8) * 0.14);

      this.bakerMesh.updateMatrixWorld();
      this.renderer.setRenderTarget(dstRT);
      this.renderer.render(this.bakeScene, cam);

      this.currentBakeIdx = 1 - this.currentBakeIdx;
      this.groundMat.uniforms.uShadowTex.value = dstRT.texture;
      this.groundMat.uniforms.uHasBake.value = 1;
    }

    this.mesh.visible = prevGroundVis;
    this.renderer.setRenderTarget(prevTarget);
    this.renderer.setClearColor(prevClearColor, prevClearAlpha);
    return true;
  }

  renderReflection(mainCamera) {
    if (!this.config.visible || !this.config.groundReflection) return;
    if (mainCamera.position.y < this.mesh.position.y) return;

    const mirrorY = this.mesh.position.y;
    const cam = this.reflectorCam;
    cam.fov = mainCamera.fov;
    cam.aspect = mainCamera.aspect;
    cam.near = mainCamera.near;
    cam.far = mainCamera.far;
    cam.updateProjectionMatrix();

    cam.position.copy(mainCamera.position);
    cam.position.y = 2 * mirrorY - mainCamera.position.y;

    const target = new THREE.Vector3(0, 0, -1).applyQuaternion(mainCamera.quaternion).add(mainCamera.position);
    target.y = 2 * mirrorY - target.y;
    cam.up.set(0, 1, 0).applyQuaternion(mainCamera.quaternion);
    cam.up.y = -cam.up.y;
    cam.lookAt(target);
    cam.updateMatrixWorld();

    this.textureMatrix.set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0
    );
    this.textureMatrix.multiply(cam.projectionMatrix);
    this.textureMatrix.multiply(cam.matrixWorldInverse);
    this.textureMatrix.multiply(this.mesh.matrixWorld);

    const prevTarget = this.renderer.getRenderTarget();
    const prevBg = this.scene.background;
    const prevVis = this.mesh.visible;

    this.mesh.visible = false;
    this.scene.background = null;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setRenderTarget(this.reflectorRT);
    this.renderer.clear();
    this.renderer.render(this.scene, cam);

    this.scene.background = prevBg;
    this.mesh.visible = prevVis;
    this.renderer.setRenderTarget(prevTarget);
  }

  dispose() {
    this.bakeRT0.dispose();
    this.bakeRT1.dispose();
    this.reflectorRT.dispose();
    this.shadowDepthRT.dispose();
    this.bakerGeo.dispose();
    this.bakerMat.dispose();
    this.depthMat.dispose();
    this.groundGeo.dispose();
    this.groundMat.dispose();
  }
}
