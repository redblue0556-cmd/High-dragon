import * as THREE from 'three';

/**
 * Creates an animated 4D Astral Chrono-Rift void ocean with rippling spacetime grid lines,
 * plasma nebula bands, and harmonic starlight flares.
 * @param {object} [opts]
 * @param {number} [opts.width=150]
 * @param {number} [opts.depth=72]
 * @param {number} [opts.segsX=64]
 * @param {number} [opts.segsY=32]
 */
export function createAstralSurface(opts = {}) {
  const width = opts.width ?? 150;
  const depth = opts.depth ?? 72;
  const geometry = new THREE.PlaneGeometry(width, depth, opts.segsX ?? 64, opts.segsY ?? 32);
  geometry.rotateX(-Math.PI / 2);

  const uniforms = {
    uTime: { value: 0 },
    uVoidColor: { value: new THREE.Color(opts.voidColor ?? '#120524') },
    uPlasmaColor: { value: new THREE.Color(opts.plasmaColor ?? '#c026d3') },
    uHoloColor: { value: new THREE.Color(opts.holoColor ?? '#38bdf8') },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      void main() {
        vec3 pos = position;
        float d = length(pos.xz * 0.08);
        pos.y += sin(d * 3.2 - uTime * 2.2) * 0.28 + cos(pos.x * 0.25 + uTime) * 0.14;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uVoidColor;
      uniform vec3 uPlasmaColor;
      uniform vec3 uHoloColor;
      varying vec3 vWorldPos;

      void main() {
        vec2 p = vWorldPos.xz * 0.35;
        float r = length(p);
        float warp = sin(r * 1.4 - uTime * 2.2) * 0.5 + 0.5;
        float gx = abs(fract(p.x * 0.45 + sin(p.y * 0.3 + uTime * 0.4) * 0.15) - 0.5);
        float gz = abs(fract(p.y * 0.45 + cos(p.x * 0.3 - uTime * 0.4) * 0.15) - 0.5);
        float gridLine = smoothstep(0.46, 0.495, max(gx, gz));

        float swirl = sin(p.x * 0.5 + p.y * 0.4 + uTime * 1.2) * 0.5 + 0.5;
        vec3 col = mix(uVoidColor, uPlasmaColor * 0.65, swirl * 0.65);
        col += mix(uPlasmaColor, uHoloColor, warp) * gridLine * 0.85;
        col += uHoloColor * pow(warp, 4.0) * 0.32;

        float dist = length(cameraPosition - vWorldPos);
        col = mix(col, uVoidColor, smoothstep(50.0, 112.0, dist));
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
