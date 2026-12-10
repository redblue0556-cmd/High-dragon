import * as THREE from 'three';

/**
 * Creates an animated 3D Frozen Aurora Glacier abyss surface with crystalline fissures,
 * subsurface cryo scatter, and drifting frost shimmer.
 * @param {object} [opts]
 * @param {number} [opts.width=150]
 * @param {number} [opts.depth=72]
 * @param {number} [opts.segsX=64]
 * @param {number} [opts.segsY=32]
 */
export function createIceSurface(opts = {}) {
  const width = opts.width ?? 150;
  const depth = opts.depth ?? 72;
  const geometry = new THREE.PlaneGeometry(width, depth, opts.segsX ?? 64, opts.segsY ?? 32);
  geometry.rotateX(-Math.PI / 2);

  const uniforms = {
    uTime: { value: 0 },
    uAbyssColor: { value: new THREE.Color(opts.abyssColor ?? '#082f49') },
    uGlacierColor: { value: new THREE.Color(opts.glacierColor ?? '#0284c7') },
    uFrostColor: { value: new THREE.Color(opts.frostColor ?? '#e0f2fe') },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      void main() {
        vec3 pos = position;
        pos.y += sin(pos.x * 0.14 + uTime * 0.7) * cos(pos.z * 0.16 - uTime * 0.5) * 0.18;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uAbyssColor;
      uniform vec3 uGlacierColor;
      uniform vec3 uFrostColor;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        vec2 uv = vWorldPos.xz * 0.18;
        float drift = noise(uv + vec2(uTime * 0.14, uTime * 0.06));
        float aurora = sin(vWorldPos.x * 0.18 + uTime * 0.8 + drift * 3.0) * 0.5 + 0.5;
        float crack = 1.0 - abs(noise(uv * 2.6) * 2.0 - 1.0);
        float iceVein = pow(crack, 4.0);

        vec3 col = mix(uAbyssColor, uGlacierColor, clamp(drift * 0.85 + aurora * 0.35, 0.0, 1.0));
        col += uFrostColor * iceVein * 0.85;
        col += vec3(0.15, 0.65, 0.85) * aurora * 0.18;

        float dist = length(cameraPosition - vWorldPos);
        col = mix(col, uAbyssColor * 0.6, smoothstep(50.0, 110.0, dist));
        gl_FragColor = vec4(col, 1.0);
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
