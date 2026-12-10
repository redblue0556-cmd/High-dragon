import * as THREE from 'three';

/**
 * Creates a realistic animated 3D Molten Lava / Magma river surface using GLSL FBM convection waves,
 * incandescent thermal fissures, shifting dark cooled basalt crust, and bright ember hotspots.
 * @param {object} [opts]
 * @param {number} [opts.width=150]
 * @param {number} [opts.depth=72]
 * @param {number} [opts.segsX=64]
 * @param {number} [opts.segsY=32]
 * @param {string} [opts.crustColor='#180705']
 * @param {string} [opts.magmaColor='#ea580c']
 * @param {string} [opts.coreColor='#fef08a']
 * @param {number} [opts.swellHeight=0.28]
 * @param {number} [opts.flowSpeed=0.45]
 */
export function createLavaSurface(opts = {}) {
  const width = opts.width ?? 150;
  const depth = opts.depth ?? 72;
  const segsX = opts.segsX ?? 64;
  const segsY = opts.segsY ?? 32;

  const geometry = new THREE.PlaneGeometry(width, depth, segsX, segsY);
  geometry.rotateX(-Math.PI / 2);

  const uniforms = {
    uTime: { value: 0 },
    uCrustColor: { value: new THREE.Color(opts.crustColor ?? '#180705') },
    uMagmaColor: { value: new THREE.Color(opts.magmaColor ?? '#ea580c') },
    uCoreColor: { value: new THREE.Color(opts.coreColor ?? '#fef08a') },
    uSwellHeight: { value: opts.swellHeight ?? 0.28 },
    uFlowSpeed: { value: opts.flowSpeed ?? 0.45 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uSwellHeight;
      uniform float uFlowSpeed;

      varying vec3 vWorldPos;
      varying float vSwell;

      void main() {
        float t = uTime * uFlowSpeed;
        vec3 pos = position;
        float swell = sin(pos.x * 0.16 + t * 1.4) * cos(pos.z * 0.22 - t * 0.9) * uSwellHeight;
        swell += sin(pos.x * 0.41 + pos.z * 0.31 + t * 2.1) * (uSwellHeight * 0.35);
        pos.y += swell;
        vSwell = swell / max(0.05, uSwellHeight);

        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uFlowSpeed;
      uniform vec3 uCrustColor;
      uniform vec3 uMagmaColor;
      uniform vec3 uCoreColor;

      varying vec3 vWorldPos;
      varying float vSwell;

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

      float fbm(vec2 p) {
        float v = 0.0;
        float amp = 0.52;
        for (int i = 0; i < 3; i++) {
          v += amp * noise(p);
          p *= 2.08;
          amp *= 0.5;
        }
        return v;
      }

      void main() {
        float t = uTime * uFlowSpeed;
        vec2 uv = vWorldPos.xz * 0.14;

        // Advected domain-warped magma flow
        vec2 warp = vec2(
          fbm(uv + vec2(t * 0.35, -t * 0.2)),
          fbm(uv + vec2(-t * 0.28, t * 0.32) + vec2(5.2, 1.3))
        );
        float molten = fbm(uv * 1.45 + warp * 1.7 + vec2(t * 0.25, 0.0));
        float cracks = 1.0 - abs(noise(uv * 3.1 + warp * 1.5) * 2.0 - 1.0);
        float vein = pow(cracks, 3.2);

        float heat = clamp(molten * 0.88 + vein * 0.65 + vSwell * 0.14, 0.0, 1.25);

        vec3 col = mix(uCrustColor, uMagmaColor, smoothstep(0.28, 0.66, heat));
        col = mix(col, uCoreColor, smoothstep(0.68, 1.05, heat));

        // Incandescent pulsing ember veins
        float pulse = 0.85 + 0.15 * sin(uTime * 3.5 + molten * 6.0);
        col += uCoreColor * vein * 0.45 * pulse;

        float dist = length(cameraPosition - vWorldPos);
        float fogFactor = smoothstep(50.0, 112.0, dist);
        col = mix(col, uCrustColor * 0.65, fogFactor);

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
