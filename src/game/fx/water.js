import * as THREE from 'three';

/**
 * Creates a realistic animated 3D Water / River surface using custom GLSL vertex waves,
 * multi-layered water caustics, Fresnel sky reflection, and shoreline/crest foam.
 * @param {object} [opts]
 * @param {number} [opts.width=150]
 * @param {number} [opts.depth=72]
 * @param {number} [opts.segsX=72]
 * @param {number} [opts.segsY=36]
 * @param {string} [opts.deepColor='#042f2e']
 * @param {string} [opts.shallowColor='#0d9488']
 * @param {string} [opts.foamColor='#d1fae5']
 * @param {string} [opts.skyColor='#bae6fd']
 * @param {number} [opts.waveHeight=0.32]
 * @param {number} [opts.flowSpeed=1.0]
 */
export function createWaterSurface(opts = {}) {
  const width = opts.width ?? 150;
  const depth = opts.depth ?? 72;
  const segsX = opts.segsX ?? 72;
  const segsY = opts.segsY ?? 36;

  const geometry = new THREE.PlaneGeometry(width, depth, segsX, segsY);
  geometry.rotateX(-Math.PI / 2);

  const uniforms = {
    uTime: { value: 0 },
    uDeepColor: { value: new THREE.Color(opts.deepColor ?? '#042f2e') },
    uShallowColor: { value: new THREE.Color(opts.shallowColor ?? '#0d9488') },
    uFoamColor: { value: new THREE.Color(opts.foamColor ?? '#d1fae5') },
    uSkyColor: { value: new THREE.Color(opts.skyColor ?? '#bae6fd') },
    uWaveHeight: { value: opts.waveHeight ?? 0.32 },
    uFlowSpeed: { value: opts.flowSpeed ?? 1.0 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uWaveHeight;
      uniform float uFlowSpeed;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormalEst;
      varying float vCrest;

      float waveFn(vec2 p, float t) {
        float w1 = sin(p.x * 0.24 + t * 1.6) * cos(p.y * 0.18 + t * 1.1);
        float w2 = sin(p.x * 0.52 - p.y * 0.34 + t * 2.3) * 0.45;
        float w3 = cos(p.x * 0.95 + p.y * 0.85 - t * 3.1) * 0.22;
        return (w1 + w2 + w3) * uWaveHeight;
      }

      void main() {
        vUv = uv;
        float t = uTime * uFlowSpeed;
        vec3 pos = position;

        float h = waveFn(pos.xz, t);
        float hx = waveFn(pos.xz + vec2(0.35, 0.0), t);
        float hz = waveFn(pos.xz + vec2(0.0, 0.35), t);

        pos.y += h;
        vCrest = clamp((h / max(0.05, uWaveHeight)) * 0.5 + 0.5, 0.0, 1.0);

        vec3 n = normalize(vec3(h - hx, 0.35, h - hz));
        vNormalEst = normalize(normalMatrix * n);

        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uFlowSpeed;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uFoamColor;
      uniform vec3 uSkyColor;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormalEst;
      varying float vCrest;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float caustics(vec2 p, float t) {
        float n1 = noise(p * 1.4 + vec2(t * 0.55, -t * 0.35));
        float n2 = noise(p * 2.7 - vec2(t * 0.42, t * 0.62));
        float ridge = 1.0 - abs(n1 - n2) * 2.2;
        return pow(clamp(ridge, 0.0, 1.0), 3.0);
      }

      void main() {
        float t = uTime * uFlowSpeed;
        vec2 flowCoord = vWorldPos.xz * 0.22;

        // Animated dual-layer caustics & surface ripples
        float cVal = caustics(flowCoord, t);
        float ripple = noise(flowCoord * 3.8 + vec2(t * 0.9, t * 0.4));

        vec3 baseCol = mix(uDeepColor, uShallowColor, clamp(vCrest * 0.8 + ripple * 0.25, 0.0, 1.0));
        baseCol += uFoamColor * cVal * 0.32;

        // Fresnel sky & specular glint
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 surfN = normalize(vec3(vNormalEst.x, abs(vNormalEst.y) + 0.35, vNormalEst.z));
        float fresnel = pow(1.0 - clamp(dot(viewDir, surfN), 0.0, 1.0), 3.0);
        baseCol = mix(baseCol, uSkyColor, fresnel * 0.58);

        // Crisp sun specular sparkle on wave crests
        vec3 lightDir = normalize(vec3(0.45, 0.78, 0.42));
        vec3 halfVec = normalize(lightDir + viewDir);
        float spec = pow(max(dot(surfN, halfVec), 0.0), 42.0);
        baseCol += uFoamColor * spec * 0.95;

        // Whitewater foam highlights along high wave crests
        float foamMask = smoothstep(0.66, 0.94, vCrest + ripple * 0.16);
        baseCol = mix(baseCol, uFoamColor, foamMask * 0.42);

        // Distance horizon fog blend
        float dist = length(cameraPosition - vWorldPos);
        float fogFactor = smoothstep(45.0, 108.0, dist);
        baseCol = mix(baseCol, uDeepColor * 0.45, fogFactor);

        gl_FragColor = vec4(baseCol, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);

  return {
    mesh,
    /** @param {number} elapsedTime */
    update(elapsedTime) {
      uniforms.uTime.value = elapsedTime;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
