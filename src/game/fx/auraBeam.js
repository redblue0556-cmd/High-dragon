import * as THREE from 'three';

const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _colorTmp = new THREE.Color();
const _white = new THREE.Color('#ffffff');

/**
 * Builds a Body-to-Weapon Aura Conduit FX rig mounted inside Fighter3DRig's bodyPivot.
 * Renders an animated GLSL energy stream beam connecting chest core -> weapon hand
 * plus 4 traveling energy orbs that physically flow from the body into the held weapon!
 */
export function createAuraTransferEffect(accentHex = '#fbbf24') {
  const group = new THREE.Group();
  group.visible = false;

  const beamUniforms = {
    uTime: { value: 0 },
    uCharge: { value: 0 },
    uColor: { value: new THREE.Color(accentHex) },
  };

  // Hollow plasma cylinder stretched along Y axis (length 1 -> scaled dynamically)
  const beamGeo = new THREE.CylinderGeometry(0.11, 0.22, 1, 12, 1, true);
  const beamMat = new THREE.ShaderMaterial({
    uniforms: beamUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uCharge;
      uniform vec3 uColor;
      varying vec2 vUv;

      void main() {
        // vUv.y = 0 at body chest core -> 1 at weapon hand
        float flow = fract(vUv.y * 3.0 - uTime * 3.6);
        float pulse = smoothstep(0.0, 0.35, flow) * smoothstep(1.0, 0.45, flow);
        float strand = sin(vUv.x * 18.84 + vUv.y * 10.0 - uTime * 9.0) * 0.5 + 0.5;
        float coreEdge = smoothstep(0.0, 0.15, vUv.y) * smoothstep(1.0, 0.85, vUv.y);
        float alpha = (0.28 + pulse * 0.55 + strand * 0.28) * coreEdge * uCharge;
        vec3 col = mix(uColor, vec3(1.0), pulse * 0.55);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
      }
    `,
  });
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);

  // Chest Energy Origin Core (body aura reservoir)
  const chestCoreMat = new THREE.MeshBasicMaterial({
    color: accentHex,
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const chestCore = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), chestCoreMat);

  // 4 Traveling Energy Pulse Nodes sliding from chest -> shoulder -> weapon hand
  const orbGeo = new THREE.SphereGeometry(0.095, 10, 8);
  /** @type {THREE.Mesh[]} */
  const orbs = [];
  for (let i = 0; i < 4; i++) {
    const orbMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const orb = new THREE.Mesh(orbGeo, orbMat);
    orbs.push(orb);
    group.add(orb);
  }

  group.add(beamMesh, chestCore);

  return {
    group,
    beamMesh,
    chestCore,
    orbs,
    beamUniforms,
    dispose() {
      beamGeo.dispose();
      beamMat.dispose();
      chestCore.geometry.dispose();
      chestCoreMat.dispose();
      orbGeo.dispose();
      orbs.forEach((o) => {
        /** @type {THREE.Material} */ (o.material).dispose();
      });
    },
  };
}

/**
 * Updates the Body-to-Weapon Aura Transfer FX in bodyPivot local space.
 * @param {ReturnType<typeof createAuraTransferEffect>} fx
 * @param {object} params
 * @param {THREE.Vector3} params.origin Chest core start in bodyPivot local space
 * @param {THREE.Vector3} params.shoulder Shoulder waypoint in bodyPivot local space
 * @param {THREE.Vector3} params.target Weapon hand end in bodyPivot local space
 * @param {number} params.time
 * @param {number} params.transferIntensity 0..1 strength of body->weapon energy flow
 * @param {string} params.colorHex
 */
export function updateAuraTransferEffect(fx, params) {
  const { origin, shoulder, target, time, transferIntensity, colorHex } = params;
  if (transferIntensity <= 0.02) {
    fx.group.visible = false;
    return;
  }

  fx.group.visible = true;
  _colorTmp.set(colorHex);
  fx.beamUniforms.uTime.value = time;
  fx.beamUniforms.uCharge.value = transferIntensity;
  fx.beamUniforms.uColor.value.copy(_colorTmp);

  // Stretch & orient main energy stream beam from chest core to weapon hand
  _dir.subVectors(target, origin);
  const len = Math.max(0.05, _dir.length());
  _mid.addVectors(origin, target).multiplyScalar(0.5);
  fx.beamMesh.position.copy(_mid);
  fx.beamMesh.scale.set(0.75 + transferIntensity * 0.45, len, 0.75 + transferIntensity * 0.45);
  _quat.setFromUnitVectors(_up, _dir.normalize());
  fx.beamMesh.quaternion.copy(_quat);

  // Chest Aura Reservoir swells during gather & tapers as energy transfers to weapon
  const chestMat = /** @type {THREE.MeshBasicMaterial} */ (fx.chestCore.material);
  chestMat.color.copy(_colorTmp);
  chestMat.opacity = transferIntensity * 0.72;
  fx.chestCore.position.copy(origin);
  fx.chestCore.scale.setScalar(0.7 + Math.sin(time * 16) * 0.14 + transferIntensity * 0.45);

  // Animate 4 bright energy pulses racing along Chest -> Shoulder -> Weapon Hand
  for (let i = 0; i < fx.orbs.length; i++) {
    const orb = fx.orbs[i];
    const phase = (time * 2.1 + i / fx.orbs.length) % 1;
    // Quadratic Bezier interpolation: (1-t)^2 * P0 + 2(1-t)t * P1 + t^2 * P2
    const inv = 1 - phase;
    const w0 = inv * inv;
    const w1 = 2 * inv * phase;
    const w2 = phase * phase;

    orb.position.set(
      origin.x * w0 + shoulder.x * w1 + target.x * w2,
      origin.y * w0 + shoulder.y * w1 + target.y * w2,
      origin.z * w0 + shoulder.z * w1 + target.z * w2
    );
    const pulseSize = (0.65 + Math.sin(phase * Math.PI) * 0.85) * transferIntensity;
    orb.scale.setScalar(pulseSize);
    const oMat = /** @type {THREE.MeshBasicMaterial} */ (orb.material);
    oMat.color.copy(_colorTmp).lerp(_white, 0.45);
    oMat.opacity = transferIntensity * Math.sin(phase * Math.PI);
  }
}
