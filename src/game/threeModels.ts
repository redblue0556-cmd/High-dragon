import * as THREE from 'three';
import { CHARACTERS, WEAPONS } from './catalog';
import {
  getBrushedMetalTexture,
  getDragonMistTexture,
  getDragonScaleTextures,
  getRuneRingTexture,
} from './threeShared';
import { createAuraTransferEffect, updateAuraTransferEffect } from './fx/auraBeam.js';
import { CharacterId, HurtReactionKind, WeaponId, WeaponThrowStyle } from './types';

export function getWeaponThrowStyle(weaponId: WeaponId): WeaponThrowStyle {
  switch (weaponId) {
    case 'golden_spear':
    case 'frost_lance':
    case 'lightning_trident':
      return 'spear';
    case 'tactical_knife':
    case 'venom_kunai':
    case 'shuriken_star':
    case 'twin_fangs':
    case 'frost_katana':
    case 'phoenix_feather':
      return 'knife';
    case 'obsidian_axe':
    case 'shadow_scythe':
    case 'crimson_chakram':
    case 'saw_cleaver':
      return 'heavy';
    case 'dragon_fireball':
    case 'void_orb':
    case 'meteor_shard':
    case 'chrono_disc':
    case 'hellfire_skull':
    case 'tesla_coil':
      return 'aura';
    default:
      return 'ordnance';
  }
}

export function getThrowWindupDuration(weaponId: WeaponId): number {
  switch (getWeaponThrowStyle(weaponId)) {
    case 'knife':
      return 0.84;
    case 'ordnance':
      return 0.96;
    case 'spear':
      return 1.04;
    case 'heavy':
      return 1.08;
    case 'aura':
      return 1.38;
  }
}

const _tmpAuraColor = new THREE.Color();
const _tmpChest = new THREE.Vector3();
const _tmpShoulder = new THREE.Vector3();
const _tmpHand = new THREE.Vector3();
const _xAxis = new THREE.Vector3(1, 0, 0);
const _tmpDragonTarget = new THREE.Vector3();
const _tmpDragonDir = new THREE.Vector3();
const _tmpMistTint = new THREE.Color();

function smoothstep01(e0: number, e1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function makeStdMat(
  color: string | number,
  opts?: {
    metalness?: number;
    roughness?: number;
    emissive?: string | number;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    side?: THREE.Side;
    useBrushedMetal?: boolean;
  }
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    metalness: opts?.metalness ?? 0.28,
    roughness: opts?.roughness ?? 0.52,
    emissive: opts?.emissive ?? 0x000000,
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    transparent: opts?.transparent ?? false,
    opacity: opts?.opacity ?? 1,
    side: opts?.side ?? THREE.FrontSide,
    map: opts?.useBrushedMetal ? getBrushedMetalTexture() : null,
  });
}

function enableShadows(obj: THREE.Object3D, cast = true, receive = true): void {
  obj.traverse((child) => {
    const m = child as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = cast;
      m.receiveShadow = receive;
    }
  });
}

/**
 * Builds composite PBR 3D weapon geometry for every single one of the 28 weapons.
 * Oriented pointing along +X axis by default (origin at center of mass).
 */
export function buildWeapon3DMesh(weaponId: WeaponId): THREE.Group {
  const def = WEAPONS[weaponId];
  const group = new THREE.Group();
  group.name = `weapon_${weaponId}`;

  const steelMat = makeStdMat('#d8e2ee', { metalness: 0.88, roughness: 0.22, useBrushedMetal: true });
  const darkIronMat = makeStdMat('#2b3342', { metalness: 0.78, roughness: 0.36 });
  const brassMat = makeStdMat('#eab308', { metalness: 0.86, roughness: 0.26 });
  const woodMat = makeStdMat('#5c3822', { metalness: 0.06, roughness: 0.84 });
  const coreGlowMat = makeStdMat(def.coreColor, {
    metalness: 0.15,
    roughness: 0.25,
    emissive: def.coreColor,
    emissiveIntensity: 1.5,
  });

  switch (weaponId) {
    case 'tactical_knife': {
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.72, 4), steelMat);
      blade.rotation.z = -Math.PI / 2;
      blade.scale.set(0.45, 1, 1.35);
      blade.position.x = 0.24;

      const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.028, 0.06), darkIronMat);
      fuller.position.x = 0.16;

      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.09), darkIronMat);
      guard.position.x = -0.1;

      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.32, 10), woodMat);
      grip.rotation.z = Math.PI / 2;
      grip.position.x = -0.28;

      const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), brassMat);
      pommel.position.x = -0.45;
      group.add(blade, fuller, guard, grip, pommel);
      break;
    }

    case 'venom_kunai': {
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.56, 4), darkIronMat);
      head.rotation.z = -Math.PI / 2;
      head.scale.set(0.35, 1, 1.2);
      head.position.x = 0.24;

      const toxinEdge = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.44, 4), coreGlowMat);
      toxinEdge.rotation.z = -Math.PI / 2;
      toxinEdge.scale.set(0.28, 1, 1.32);
      toxinEdge.position.x = 0.26;

      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.34, 8), darkIronMat);
      shaft.rotation.z = Math.PI / 2;
      shaft.position.x = -0.15;

      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 8, 20), brassMat);
      ring.position.x = -0.38;
      group.add(head, toxinEdge, shaft, ring);
      break;
    }

    case 'obsidian_axe': {
      const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.96, 10), woodMat);
      haft.rotation.z = Math.PI / 2;
      haft.position.x = -0.05;

      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 10), darkIronMat);
      collar.rotation.z = Math.PI / 2;
      collar.position.x = 0.25;

      const obsidianMat = makeStdMat('#18181b', {
        metalness: 0.45,
        roughness: 0.16,
        emissive: '#f43f5e',
        emissiveIntensity: 0.65,
      });
      const bladeTop = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.32, 0.06), obsidianMat);
      bladeTop.position.set(0.28, 0.18, 0);
      bladeTop.rotation.z = 0.28;

      const bladeBottom = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.055), obsidianMat);
      bladeBottom.position.set(0.26, -0.14, 0);
      bladeBottom.rotation.z = -0.22;

      const edgeGlow = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.56, 0.03), coreGlowMat);
      edgeGlow.position.set(0.43, 0.03, 0);
      group.add(haft, collar, bladeTop, bladeBottom, edgeGlow);
      break;
    }

    case 'plasma_grenade': {
      const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 1), darkIronMat);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.035, 8, 24), steelMat);
      band.rotation.x = Math.PI / 2;
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), coreGlowMat);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.12, 10), steelMat);
      cap.position.y = 0.24;
      const pin = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.015, 6, 16), brassMat);
      pin.position.set(0.09, 0.28, 0);
      group.add(body, band, core, cap, pin);
      break;
    }

    case 'mini_rocket': {
      const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.66, 14), steelMat);
      fuselage.rotation.z = -Math.PI / 2;

      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.28, 14), makeStdMat('#dc2626', { metalness: 0.45, roughness: 0.35 }));
      nose.rotation.z = -Math.PI / 2;
      nose.position.x = 0.46;

      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.1, 14), brassMat);
      stripe.rotation.z = -Math.PI / 2;
      stripe.position.x = 0.2;

      const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.14, 12), coreGlowMat);
      nozzle.rotation.z = Math.PI / 2;
      nozzle.position.x = -0.38;

      group.add(fuselage, nose, stripe, nozzle);
      for (let i = 0; i < 4; i++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.025), darkIronMat);
        const angle = (i * Math.PI) / 2;
        fin.position.set(-0.24, Math.cos(angle) * 0.13, Math.sin(angle) * 0.13);
        fin.rotation.x = angle;
        group.add(fin);
      }
      break;
    }

    case 'laser_bolt': {
      const core = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.72, 6, 12), coreGlowMat);
      core.rotation.z = -Math.PI / 2;
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.3, 12), darkIronMat);
      sleeve.rotation.z = -Math.PI / 2;
      sleeve.position.x = -0.1;
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.018, 8, 20), brassMat);
        ring.rotation.y = Math.PI / 2;
        ring.position.x = -0.18 + i * 0.14;
        group.add(ring);
      }
      group.add(core, sleeve);
      break;
    }

    case 'dragon_fireball': {
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 14), coreGlowMat);
      const outer = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.31, 0),
        makeStdMat('#ea580c', {
          metalness: 0.1,
          roughness: 0.4,
          emissive: '#f97316',
          emissiveIntensity: 1.3,
          transparent: true,
          opacity: 0.68,
        })
      );
      group.add(core, outer);
      for (let i = 0; i < 5; i++) {
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.34, 6), coreGlowMat);
        const a = (i / 5) * Math.PI * 2;
        flame.position.set(-0.22, Math.cos(a) * 0.12, Math.sin(a) * 0.12);
        flame.rotation.z = Math.PI / 2;
        group.add(flame);
      }
      break;
    }

    case 'void_orb': {
      const blackHole = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 20, 16),
        makeStdMat('#090414', { metalness: 0.9, roughness: 0.1, emissive: '#a21caf', emissiveIntensity: 0.9 })
      );
      const aura = new THREE.Mesh(
        new THREE.SphereGeometry(0.27, 16, 12),
        makeStdMat('#e879f9', { emissive: '#d946ef', emissiveIntensity: 1.4, transparent: true, opacity: 0.35 })
      );
      const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.022, 8, 28), coreGlowMat);
      ring1.rotation.set(0.65, 0.25, 0);
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.018, 8, 28), brassMat);
      ring2.rotation.set(-0.55, 0.85, 0.3);
      group.add(blackHole, aura, ring1, ring2);
      break;
    }

    case 'shuriken_star': {
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 16), darkIronMat);
      hub.rotation.x = Math.PI / 2;
      const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), coreGlowMat);
      group.add(hub, jewel);
      for (let i = 0; i < 4; i++) {
        const blade = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.38, 4), steelMat);
        const a = (i * Math.PI) / 2;
        blade.position.set(Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0);
        blade.rotation.z = a - Math.PI / 2;
        blade.scale.set(1, 1, 0.32);
        group.add(blade);
      }
      break;
    }

    case 'crimson_chakram': {
      const outer = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.045, 10, 32), steelMat);
      const inner = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.028, 8, 28), makeStdMat('#991b1b', { metalness: 0.6, roughness: 0.3, emissive: '#fb923c', emissiveIntensity: 0.7 }));
      const cross1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 0.03), brassMat);
      const cross2 = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.42, 0.03), brassMat);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), coreGlowMat);
      group.add(outer, inner, cross1, cross2, gem);
      break;
    }

    case 'frost_katana': {
      const iceMat = makeStdMat('#67e8f9', {
        metalness: 0.35,
        roughness: 0.12,
        emissive: '#06b6d4',
        emissiveIntensity: 0.9,
      });
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.09, 0.035), iceMat);
      blade.position.x = 0.2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 4), iceMat);
      tip.rotation.z = -Math.PI / 2;
      tip.scale.set(0.4, 1, 1);
      tip.position.x = 0.64;
      const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 8), brassMat);
      tsuba.rotation.z = Math.PI / 2;
      tsuba.position.x = -0.18;
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.3, 10), darkIronMat);
      hilt.rotation.z = Math.PI / 2;
      hilt.position.x = -0.35;
      group.add(blade, tip, tsuba, hilt);
      break;
    }

    case 'shadow_scythe': {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 1.0, 10), darkIronMat);
      shaft.rotation.z = Math.PI / 2;
      shaft.position.x = -0.05;
      const crescent = new THREE.Mesh(
        new THREE.TorusGeometry(0.28, 0.048, 8, 18, Math.PI * 1.05),
        steelMat
      );
      crescent.position.set(0.32, -0.1, 0);
      crescent.rotation.z = -0.6;
      const edge = new THREE.Mesh(
        new THREE.TorusGeometry(0.31, 0.018, 6, 18, Math.PI),
        coreGlowMat
      );
      edge.position.copy(crescent.position);
      edge.rotation.copy(crescent.rotation);
      const skullGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), coreGlowMat);
      skullGem.position.set(0.36, 0.14, 0);
      group.add(shaft, crescent, edge, skullGem);
      break;
    }

    case 'golden_spear': {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.96, 10), woodMat);
      shaft.rotation.z = Math.PI / 2;
      shaft.position.x = -0.14;
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.055, 0.14, 10), brassMat);
      collar.rotation.z = -Math.PI / 2;
      collar.position.x = 0.34;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.44, 4), brassMat);
      tip.rotation.z = -Math.PI / 2;
      tip.scale.set(0.42, 1, 1.15);
      tip.position.x = 0.6;
      const wing1 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.03), coreGlowMat);
      wing1.position.set(0.32, 0.1, 0);
      wing1.rotation.z = -0.5;
      const wing2 = wing1.clone();
      wing2.position.y = -0.1;
      wing2.rotation.z = 0.5;
      group.add(shaft, collar, tip, wing1, wing2);
      break;
    }

    case 'twin_fangs': {
      const centerProng = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.66, 6), steelMat);
      centerProng.rotation.z = -Math.PI / 2;
      centerProng.position.x = 0.24;
      const guard = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 8, 18, Math.PI), coreGlowMat);
      guard.rotation.z = -Math.PI / 2;
      guard.position.x = -0.05;
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.28, 8), darkIronMat);
      hilt.rotation.z = Math.PI / 2;
      hilt.position.x = -0.22;
      group.add(centerProng, guard, hilt);
      break;
    }

    case 'saw_cleaver': {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.045, 24), steelMat);
      disc.rotation.x = Math.PI / 2;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 12), brassMat);
      hub.rotation.x = Math.PI / 2;
      group.add(disc, hub);
      for (let i = 0; i < 12; i++) {
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 4), coreGlowMat);
        const a = (i / 12) * Math.PI * 2;
        tooth.position.set(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0);
        tooth.rotation.z = a - Math.PI / 2 + 0.25;
        group.add(tooth);
      }
      break;
    }

    case 'magma_mortar': {
      const shell = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.34, 8, 16), darkIronMat);
      shell.rotation.z = -Math.PI / 2;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.028, 8, 24), brassMat);
      ring.rotation.y = Math.PI / 2;
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), coreGlowMat);
      tip.position.x = 0.26;
      const vents = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.02, 8, 20), coreGlowMat);
      vents.rotation.y = Math.PI / 2;
      vents.position.x = -0.14;
      group.add(shell, ring, tip, vents);
      break;
    }

    case 'cryo_cannon': {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.56, 14), steelMat);
      tank.rotation.z = -Math.PI / 2;
      const windowCore = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.24, 14), coreGlowMat);
      windowCore.rotation.z = -Math.PI / 2;
      const end1 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), brassMat);
      end1.position.x = 0.28;
      const end2 = end1.clone();
      end2.position.x = -0.28;
      group.add(tank, windowCore, end1, end2);
      break;
    }

    case 'railgun_slug': {
      const dart = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.92, 8), steelMat);
      dart.rotation.z = -Math.PI / 2;
      dart.position.x = 0.1;
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.45, 10), coreGlowMat);
      core.rotation.z = -Math.PI / 2;
      core.position.x = -0.22;
      for (let i = 0; i < 3; i++) {
        const coil = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 8, 18), brassMat);
        coil.rotation.y = Math.PI / 2;
        coil.position.x = -0.25 + i * 0.16;
        group.add(coil);
      }
      group.add(dart, core);
      break;
    }

    case 'cluster_bomb': {
      const mainSphere = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), darkIronMat);
      const glowBand = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.032, 8, 24), coreGlowMat);
      group.add(mainSphere, glowBand);
      for (let i = 0; i < 4; i++) {
        const pod = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), brassMat);
        const a = (i * Math.PI) / 2;
        pod.position.set(Math.cos(a) * 0.21, Math.sin(a) * 0.21, 0);
        group.add(pod);
      }
      break;
    }

    case 'tesla_coil': {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.56, 12), darkIronMat);
      shaft.rotation.z = -Math.PI / 2;
      for (let i = 0; i < 5; i++) {
        const turn = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.02, 8, 20), brassMat);
        turn.rotation.y = Math.PI / 2;
        turn.position.x = -0.2 + i * 0.1;
        group.add(turn);
      }
      const cap1 = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), coreGlowMat);
      cap1.position.x = 0.3;
      const cap2 = cap1.clone();
      cap2.position.x = -0.3;
      group.add(shaft, cap1, cap2);
      break;
    }

    case 'flintlock_shot': {
      const ironBall = new THREE.Mesh(
        new THREE.SphereGeometry(0.25, 18, 14),
        makeStdMat('#334155', { metalness: 0.85, roughness: 0.42 })
      );
      const strap1 = new THREE.Mesh(new THREE.TorusGeometry(0.252, 0.022, 8, 24), brassMat);
      const strap2 = strap1.clone();
      strap2.rotation.y = Math.PI / 2;
      const fuse = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), coreGlowMat);
      fuse.position.set(0.2, 0.18, 0);
      group.add(ironBall, strap1, strap2, fuse);
      break;
    }

    case 'acid_flask': {
      const glassMat = makeStdMat('#4ade80', {
        metalness: 0.1,
        roughness: 0.12,
        emissive: '#22c55e',
        emissiveIntensity: 0.85,
        transparent: true,
        opacity: 0.78,
      });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.23, 16, 14), glassMat);
      bulb.position.y = -0.05;
      const liquid = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), coreGlowMat);
      liquid.position.y = -0.07;
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.22, 12), glassMat);
      neck.position.y = 0.2;
      const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.1, 10), woodMat);
      cork.position.y = 0.33;
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.018, 8, 16), brassMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.18;
      group.add(bulb, liquid, neck, cork, collar);
      break;
    }

    case 'phoenix_feather': {
      const quill = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 0.86, 8), brassMat);
      quill.rotation.z = -Math.PI / 2;
      const vane = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.72, 4), coreGlowMat);
      vane.rotation.z = -Math.PI / 2;
      vane.scale.set(0.28, 1, 1.25);
      vane.position.x = 0.12;
      const flameTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), makeStdMat('#ef4444', { emissive: '#f97316', emissiveIntensity: 1.5 }));
      flameTip.position.x = 0.44;
      group.add(quill, vane, flameTip);
      break;
    }

    case 'meteor_shard': {
      const rockMat = makeStdMat('#292524', { metalness: 0.25, roughness: 0.88, emissive: '#ea580c', emissiveIntensity: 0.7 });
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), rockMat);
      rock.scale.set(1.25, 0.9, 0.95);
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), coreGlowMat);
      group.add(rock, core);
      for (let i = 0; i < 4; i++) {
        const chip = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), coreGlowMat);
        chip.position.set(-0.28 - i * 0.06, Math.sin(i * 2.1) * 0.14, Math.cos(i * 2.1) * 0.14);
        group.add(chip);
      }
      break;
    }

    case 'frost_lance': {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.56, 8), makeStdMat('#0e7490', { metalness: 0.5, roughness: 0.2 }));
      shaft.rotation.z = -Math.PI / 2;
      shaft.position.x = -0.18;
      const prism = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.62, 6), coreGlowMat);
      prism.rotation.z = -Math.PI / 2;
      prism.position.x = 0.34;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.02, 6, 18), steelMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.x = 0.05;
      group.add(shaft, prism, ring);
      break;
    }

    case 'lightning_trident': {
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.62, 10), brassMat);
      handle.rotation.z = -Math.PI / 2;
      handle.position.x = -0.16;
      const crossbar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.06), brassMat);
      crossbar.position.x = 0.15;
      group.add(handle, crossbar);
      for (const yOff of [-0.15, 0, 0.15]) {
        const prong = new THREE.Mesh(new THREE.ConeGeometry(0.048, yOff === 0 ? 0.52 : 0.38, 4), coreGlowMat);
        prong.rotation.z = -Math.PI / 2;
        prong.position.set(yOff === 0 ? 0.42 : 0.34, yOff, 0);
        group.add(prong);
      }
      break;
    }

    case 'chrono_disc': {
      const brassDisc = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.042, 10, 32), brassMat);
      const innerRune = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 8, 24), coreGlowMat);
      innerRune.rotation.x = 0.45;
      const spoke1 = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.035, 0.025), brassMat);
      const spoke2 = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.54, 0.025), brassMat);
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), coreGlowMat);
      group.add(brassDisc, innerRune, spoke1, spoke2, crystal);
      break;
    }

    case 'hellfire_skull': {
      const boneMat = makeStdMat('#d6d3d1', { metalness: 0.2, roughness: 0.55, emissive: '#c026d3', emissiveIntensity: 0.45 });
      const cranium = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 1), boneMat);
      const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.22), boneMat);
      jaw.position.set(0.1, -0.16, 0);
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), coreGlowMat);
      eyeL.position.set(0.18, 0.05, 0.09);
      const eyeR = eyeL.clone();
      eyeR.position.z = -0.09;
      const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.34, 8), makeStdMat('#18181b', { metalness: 0.6, roughness: 0.3 }));
      hornL.position.set(-0.14, 0.2, 0.14);
      hornL.rotation.set(-0.4, 0, 0.7);
      const hornR = hornL.clone();
      hornR.position.z = -0.14;
      hornR.rotation.x = 0.4;
      group.add(cranium, jaw, eyeL, eyeR, hornL, hornR);
      break;
    }
  }

  enableShadows(group, true, true);
  return group;
}

export interface FighterJointPose {
  bodyY: number;
  bodyZ: number;
  bodyRy: number;
  bodyRx: number;
  torsoRx: number;
  torsoRy: number;
  torsoRz: number;
  headRx: number;
  headRy: number;
  headRz: number;
  leftLegRz: number;
  leftKneeRz: number;
  leftFootRz: number;
  rightLegRz: number;
  rightKneeRz: number;
  rightFootRz: number;
  leftArmRx: number;
  leftArmRy: number;
  leftArmRz: number;
  leftElbowRz: number;
  rightArmRx: number;
  rightArmRy: number;
  rightArmRz: number;
  rightElbowRz: number;
  weaponRz: number;
  holsterRz: number;
}

export interface Fighter3DRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torsoPivot: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  leftElbowPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  rightElbowPivot: THREE.Group;
  weaponMount: THREE.Group;
  weaponHoldSlot: THREE.Group;
  weaponAuraGroup: THREE.Group;
  weaponChargeOrb: THREE.Mesh;
  weaponChargeHalo: THREE.Mesh;
  weaponChargeFlare: THREE.Mesh;
  leftLegPivot: THREE.Group;
  leftKneePivot: THREE.Group;
  leftFootPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  rightKneePivot: THREE.Group;
  rightFootPivot: THREE.Group;
  cloakGroup: THREE.Group;
  cloakWings: THREE.Object3D[];
  auraRing: THREE.Mesh;
  hipHolster: THREE.Group;
  channelVortex: THREE.Group;
  channelInnerRing: THREE.Mesh;
  channelOuterRing: THREE.Mesh;
  channelSpiralRingA: THREE.Mesh;
  channelSpiralRingB: THREE.Mesh;
  auraTransfer: ReturnType<typeof createAuraTransferEffect>;
  emissiveMaterials: THREE.MeshStandardMaterial[];
  baseEmissiveColors: THREE.Color[];
  poseState: FighterJointPose;
  lastAnimTime: number;
  currentWeaponId: WeaponId;
  charId: CharacterId;
}

function makeCurvedHorn(
  radiusBase: number,
  length: number,
  arch: number,
  sweepOut: number,
  mat: THREE.Material
): THREE.Mesh {
  const pts = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-length * 0.2, length * 0.42, sweepOut * 0.45),
    new THREE.Vector3(-length * 0.48 - arch * 0.4, length * 0.85, sweepOut * 0.85),
    new THREE.Vector3(-length * 0.72 - arch, length * 1.15, sweepOut * 0.65),
  ];
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, 12, radiusBase, 8, false);
  // Taper radius smoothly toward tip
  const pos = geo.attributes.position;
  const ringVerts = 9;
  const numRings = Math.floor(pos.count / ringVerts);
  for (let r = 0; r < numRings; r++) {
    const t = r / Math.max(1, numRings - 1);
    const center = curve.getPointAt(t);
    const taper = Math.max(0.06, 1 - Math.pow(t, 0.85));
    for (let v = 0; v < ringVerts; v++) {
      const idx = r * ringVerts + v;
      const vx = pos.getX(idx) - center.x;
      const vy = pos.getY(idx) - center.y;
      const vz = pos.getZ(idx) - center.z;
      pos.setXYZ(idx, center.x + vx * taper, center.y + vy * taper, center.z + vz * taper);
    }
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

function makeOrganicWingMesh(
  isDragonWyrm: boolean,
  membraneMat: THREE.Material,
  boneMat: THREE.Material,
  accentMat: THREE.Material
): THREE.Group {
  const wg = new THREE.Group();

  // Wing shape in XY plane (root at 0,0 extending toward +X outward and -Y downward)
  const shape = new THREE.Shape();
  if (isDragonWyrm) {
    shape.moveTo(0, 0.08);
    shape.bezierCurveTo(0.45, 0.55, 1.05, 0.75, 1.55, 0.45);
    shape.quadraticCurveTo(1.22, -0.05, 1.38, -0.48);
    shape.quadraticCurveTo(0.95, -0.18, 0.92, -0.62);
    shape.quadraticCurveTo(0.55, -0.25, 0.45, -0.65);
    shape.quadraticCurveTo(0.22, -0.32, 0.04, -0.45);
    shape.closePath();
  } else {
    // Feathered Valkyrie / Angelic curved wing
    shape.moveTo(0, 0.06);
    shape.bezierCurveTo(0.42, 0.62, 0.98, 0.68, 1.42, 0.34);
    shape.bezierCurveTo(1.18, -0.08, 1.04, -0.32, 0.88, -0.58);
    shape.quadraticCurveTo(0.66, -0.45, 0.52, -0.66);
    shape.quadraticCurveTo(0.32, -0.5, 0.08, -0.58);
    shape.closePath();
  }

  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.025,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.012,
    bevelThickness: 0.012,
  });
  const membrane = new THREE.Mesh(extrudeGeo, membraneMat);
  wg.add(membrane);

  // Articulated leading-edge wing spar & finger ribs
  const sparCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.06, 0.015),
    new THREE.Vector3(0.45, 0.42, 0.02),
    new THREE.Vector3(1.05, 0.54, 0.02),
    new THREE.Vector3(1.5, 0.4, 0.015),
  ]);
  const spar = new THREE.Mesh(new THREE.TubeGeometry(sparCurve, 10, 0.032, 6, false), boneMat);
  wg.add(spar);

  if (isDragonWyrm) {
    const fingers: [number, number][] = [
      [1.36, -0.44],
      [0.9, -0.56],
      [0.44, -0.6],
    ];
    for (const [fx, fy] of fingers) {
      const fCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.65, 0.42, 0.015),
        new THREE.Vector3(fx * 0.75, fy * 0.45, 0.02),
        new THREE.Vector3(fx, fy, 0.015),
      ]);
      wg.add(new THREE.Mesh(new THREE.TubeGeometry(fCurve, 6, 0.016, 5, false), boneMat));
    }
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.14, 6), accentMat);
    claw.position.set(0.65, 0.48, 0.015);
    claw.rotation.z = -0.3;
    wg.add(claw);
  }

  return wg;
}

function buildHumanHeadMesh(skinMat: THREE.Material): THREE.Group {
  const head = new THREE.Group();
  // Tapered human skull + jawline profile via LatheGeometry
  const headPts = [
    new THREE.Vector2(0.0, -0.2),
    new THREE.Vector2(0.085, -0.17),
    new THREE.Vector2(0.145, -0.07),
    new THREE.Vector2(0.168, 0.04),
    new THREE.Vector2(0.162, 0.14),
    new THREE.Vector2(0.115, 0.215),
    new THREE.Vector2(0.0, 0.24),
  ];
  const skull = new THREE.Mesh(new THREE.LatheGeometry(headPts, 16), skinMat);
  skull.scale.set(1.12, 1, 0.94);

  // Sculpted nose bridge + brow ridge
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.085, 5), skinMat);
  nose.rotation.x = Math.PI / 2;
  nose.rotation.z = -Math.PI / 2;
  nose.position.set(0.17, -0.015, 0);

  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.032, 0.19), skinMat);
  brow.position.set(0.14, 0.055, 0);

  head.add(skull, nose, brow);
  return head;
}

function buildHeadgear3D(
  headgear: CharacterId extends never ? never : ReturnType<() => (typeof CHARACTERS)[CharacterId]['visual']['headgear']>,
  primaryMat: THREE.MeshStandardMaterial,
  trimMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial
): THREE.Group {
  const g = new THREE.Group();

  switch (headgear) {
    case 'hood_mask': {
      // Sculpted assassin hood wrapping upper skull + tactical half-respirator over jaw
      const hoodPts = [
        new THREE.Vector2(0.185, -0.04),
        new THREE.Vector2(0.205, 0.08),
        new THREE.Vector2(0.18, 0.2),
        new THREE.Vector2(0.09, 0.27),
        new THREE.Vector2(0.0, 0.29),
      ];
      const hood = new THREE.Mesh(new THREE.LatheGeometry(hoodPts, 16), primaryMat);
      hood.scale.set(1.22, 1.05, 1.04);
      hood.position.x = -0.03;

      const tailHood = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.34, 8), primaryMat);
      tailHood.position.set(-0.22, 0.14, 0);
      tailHood.rotation.z = 1.05;

      const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.12, 0.15, 12), makeStdMat('#0f172a', { roughness: 0.65, metalness: 0.35 }));
      mask.position.set(0.04, -0.09, 0);
      mask.scale.set(1.12, 1, 0.94);

      const filterL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 8), accentMat);
      filterL.rotation.z = Math.PI / 2;
      filterL.position.set(0.16, -0.1, 0.075);
      const filterR = filterL.clone();
      filterR.position.z = -0.075;

      g.add(hood, tailHood, mask, filterL, filterR);
      break;
    }

    case 'exosuit_visor': {
      // Contoured Spartan/Vanguard aerodynamic helmet (smooth lathe + curved visor, no Lego box)
      const helmPts = [
        new THREE.Vector2(0.15, -0.18),
        new THREE.Vector2(0.195, -0.08),
        new THREE.Vector2(0.21, 0.05),
        new THREE.Vector2(0.185, 0.18),
        new THREE.Vector2(0.11, 0.25),
        new THREE.Vector2(0.0, 0.27),
      ];
      const helm = new THREE.Mesh(new THREE.LatheGeometry(helmPts, 18), primaryMat);
      helm.scale.set(1.22, 1.05, 1.04);

      // Curved glowing tactical visor wrap
      const visor = new THREE.Mesh(
        new THREE.CylinderGeometry(0.195, 0.185, 0.09, 16, 1, false, -Math.PI * 0.36, Math.PI * 0.72),
        accentMat
      );
      visor.rotation.y = Math.PI / 2;
      visor.position.set(0.05, 0.04, 0);

      // Jaw chin guard + crest + comm antenna
      const chinGuard = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.11, 0.12, 10), trimMat);
      chinGuard.position.set(0.07, -0.11, 0);
      chinGuard.scale.set(1.15, 1, 0.95);

      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.07, 0.055), trimMat);
      crest.position.set(-0.02, 0.26, 0);
      crest.rotation.z = -0.18;

      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.3, 6), trimMat);
      antenna.position.set(-0.14, 0.3, 0.15);
      g.add(helm, visor, chinGuard, crest, antenna);
      break;
    }

    case 'dragon_horns':
    case 'abyssal_horns': {
      // Sculpted Dragonlord diadem with sweeping curved horns
      const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.028, 8, 20), trimMat);
      circlet.rotation.x = Math.PI / 2;
      circlet.position.set(0, 0.13, 0);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), accentMat);
      gem.position.set(0.18, 0.14, 0);

      const hornMat = headgear === 'abyssal_horns' ? accentMat : trimMat;
      const hornL = makeCurvedHorn(0.052, 0.42, 0.14, 0.12, hornMat);
      hornL.position.set(-0.02, 0.16, 0.11);
      const hornR = makeCurvedHorn(0.052, 0.42, 0.14, -0.12, hornMat);
      hornR.position.set(-0.02, 0.16, -0.11);
      g.add(circlet, gem, hornL, hornR);
      break;
    }

    case 'cryo_crown': {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.022, 8, 18), trimMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.12;
      g.add(band);
      for (let i = -2; i <= 2; i++) {
        const shard = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.28 - Math.abs(i) * 0.04, 6), accentMat);
        shard.position.set(0.06, 0.24 - Math.abs(i) * 0.02, i * 0.068);
        shard.rotation.set(i * 0.18, 0, -0.15);
        g.add(shard);
      }
      break;
    }

    case 'storm_helm': {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.195, 16, 12), primaryMat);
      dome.position.y = 0.06;
      dome.scale.set(1.12, 1.05, 0.96);
      const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.03, 12, 1, false, 0, Math.PI), accentMat);
      fin.rotation.x = Math.PI / 2;
      fin.position.set(-0.02, 0.2, 0);
      const visor = new THREE.Mesh(
        new THREE.CylinderGeometry(0.19, 0.18, 0.075, 14, 1, false, -0.8, 1.6),
        accentMat
      );
      visor.rotation.y = Math.PI / 2;
      visor.position.set(0.04, 0.04, 0);
      g.add(dome, fin, visor);
      break;
    }

    case 'winged_helm': {
      const helm = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12), trimMat);
      helm.position.y = 0.06;
      helm.scale.set(1.1, 1.05, 0.96);
      const noseGuard = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.035), trimMat);
      noseGuard.position.set(0.2, -0.01, 0);
      const wingL = makeCurvedHorn(0.035, 0.34, 0.12, 0.12, accentMat);
      wingL.position.set(-0.04, 0.1, 0.16);
      const wingR = makeCurvedHorn(0.035, 0.34, 0.12, -0.12, accentMat);
      wingR.position.set(-0.04, 0.1, -0.16);
      g.add(helm, noseGuard, wingL, wingR);
      break;
    }

    case 'skull_hood': {
      const hoodPts = [
        new THREE.Vector2(0.19, -0.05),
        new THREE.Vector2(0.21, 0.1),
        new THREE.Vector2(0.16, 0.24),
        new THREE.Vector2(0.0, 0.3),
      ];
      const hood = new THREE.Mesh(new THREE.LatheGeometry(hoodPts, 14), primaryMat);
      hood.scale.set(1.24, 1.08, 1.04);
      const boneMask = new THREE.Mesh(new THREE.SphereGeometry(0.155, 12, 10), makeStdMat('#e4e4e7', { roughness: 0.4 }));
      boneMask.position.set(0.055, -0.02, 0);
      boneMask.scale.set(1.05, 1.2, 0.88);
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), accentMat);
      eyeL.position.set(0.18, 0.03, 0.058);
      const eyeR = eyeL.clone();
      eyeR.position.z = -0.058;
      g.add(hood, boneMask, eyeL, eyeR);
      break;
    }

    case 'golem_crest': {
      // Heavy forged furnace-knight helmet (curved dome & slit visor)
      const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.38, 12), primaryMat);
      helm.position.y = 0.06;
      helm.scale.set(1.12, 1, 1.02);
      const visorSlit = new THREE.Mesh(
        new THREE.CylinderGeometry(0.205, 0.205, 0.055, 14, 1, false, -0.75, 1.5),
        accentMat
      );
      visorSlit.rotation.y = Math.PI / 2;
      visorSlit.position.set(0.03, 0.04, 0);
      const hornL = makeCurvedHorn(0.048, 0.28, 0.06, 0.1, trimMat);
      hornL.position.set(0, 0.2, 0.13);
      const hornR = makeCurvedHorn(0.048, 0.28, 0.06, -0.1, trimMat);
      hornR.position.set(0, 0.2, -0.13);
      g.add(helm, visorSlit, hornL, hornR);
      break;
    }

    case 'kitsune_mask': {
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.185, 14, 12), primaryMat);
      hair.position.set(-0.02, 0.06, 0);
      const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.06, 0.22, 8), makeStdMat('#f8fafc', { roughness: 0.35 }));
      mask.rotation.z = Math.PI / 2;
      mask.position.set(0.12, 0.01, 0);
      mask.scale.set(1.1, 0.5, 0.95);
      const earL = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.18, 5), accentMat);
      earL.position.set(0.08, 0.22, 0.095);
      const earR = earL.clone();
      earR.position.z = -0.095;
      g.add(hair, mask, earL, earR);
      break;
    }

    case 'astral_halo': {
      const hood = new THREE.Mesh(new THREE.SphereGeometry(0.185, 14, 12), primaryMat);
      hood.position.y = 0.06;
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.022, 8, 28), accentMat);
      halo.position.set(-0.08, 0.14, 0);
      halo.rotation.y = Math.PI / 2;
      const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), trimMat);
      crown.position.y = 0.26;
      g.add(hood, halo, crown);
      break;
    }

    case 'plague_beak': {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.03, 18), primaryMat);
      brim.position.y = 0.17;
      const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.2, 14), primaryMat);
      hatCrown.position.y = 0.27;
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.3, 8), trimMat);
      beak.rotation.z = -Math.PI / 2 - 0.15;
      beak.position.set(0.24, -0.03, 0);
      const goggleL = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.04, 10), accentMat);
      goggleL.rotation.z = Math.PI / 2;
      goggleL.position.set(0.16, 0.05, 0.06);
      const goggleR = goggleL.clone();
      goggleR.position.z = -0.06;
      g.add(brim, hatCrown, beak, goggleL, goggleR);
      break;
    }

    case 'pirate_tricorne': {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.06, 3), primaryMat);
      brim.position.y = 0.18;
      brim.rotation.y = Math.PI / 6;
      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.018, 6, 3), trimMat);
      trim.rotation.x = Math.PI / 2;
      trim.rotation.z = Math.PI / 6;
      trim.position.y = 0.2;
      const plume = makeCurvedHorn(0.032, 0.3, 0.1, 0.1, accentMat);
      plume.position.set(-0.12, 0.22, 0.14);
      g.add(brim, trim, plume);
      break;
    }

    case 'ronin_kasa': {
      const kasaPts = [
        new THREE.Vector2(0.0, 0.32),
        new THREE.Vector2(0.18, 0.24),
        new THREE.Vector2(0.42, 0.13),
        new THREE.Vector2(0.46, 0.11),
      ];
      const kasa = new THREE.Mesh(new THREE.LatheGeometry(kasaPts, 20), makeStdMat('#a16207', { roughness: 0.72, side: THREE.DoubleSide }));
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.016, 6, 24), trimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.11;
      g.add(kasa, rim);
      break;
    }

    case 'cyber_monocle': {
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.185, 14, 12), primaryMat);
      hair.position.set(-0.02, 0.06, 0);
      const monocle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 8, 16), accentMat);
      monocle.rotation.y = Math.PI / 2;
      monocle.position.set(0.175, 0.04, 0.065);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.05, 14), accentMat);
      lens.rotation.y = Math.PI / 2;
      lens.position.copy(monocle.position);
      g.add(hair, monocle, lens);
      break;
    }
  }

  return g;
}

/**
 * Builds an anatomically contoured humanoid PBR 3D Fighter Rig grounded cleanly at y = 0.
 * Faces +X in local space.
 */
export function buildFighter3DRig(charId: CharacterId, weaponId: WeaponId): Fighter3DRig {
  const def = CHARACTERS[charId];
  const v = def.visual;
  const bulk = v.bulk;

  const root = new THREE.Group();
  root.name = `fighter_${charId}`;

  const primaryMat = makeStdMat(v.primary, { metalness: 0.46, roughness: 0.38 });
  const secondaryMat = makeStdMat(v.secondary, { metalness: 0.24, roughness: 0.56 });
  const trimMat = makeStdMat(v.trim, { metalness: 0.85, roughness: 0.22 });
  const skinMat = makeStdMat(v.skin, { metalness: 0.04, roughness: 0.62 });
  const accentMat = makeStdMat(v.accent, {
    metalness: 0.22,
    roughness: 0.24,
    emissive: v.accent,
    emissiveIntensity: 0.55,
  });

  const emissiveMaterials = [accentMat];
  const baseEmissiveColors = [new THREE.Color(v.accent)];

  // Subtle ground stance ring (y = 0.02)
  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(0.42 * bulk, 0.5 * bulk, 32),
    new THREE.MeshBasicMaterial({
      color: v.accent,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.02;
  root.add(auraRing);

  // Energy Channeling Vortex around Hero during Throw Wind-Up
  const channelVortex = new THREE.Group();
  channelVortex.visible = false;
  const runeTex = getRuneRingTexture();
  const channelInnerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.42 * bulk, 1.05 * bulk, 32),
    new THREE.MeshBasicMaterial({
      map: runeTex,
      color: v.accent,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  channelInnerRing.rotation.x = -Math.PI / 2;
  channelInnerRing.position.y = 0.06;

  const channelOuterRing = new THREE.Mesh(
    new THREE.RingGeometry(0.85 * bulk, 1.48 * bulk, 36),
    new THREE.MeshBasicMaterial({
      map: runeTex,
      color: v.accent,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  channelOuterRing.rotation.x = -Math.PI / 2;
  channelOuterRing.position.y = 0.08;

  const channelSpiralRingA = new THREE.Mesh(
    new THREE.TorusGeometry(0.76 * bulk, 0.032, 8, 32),
    new THREE.MeshBasicMaterial({
      color: v.accent,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  channelSpiralRingA.position.y = 1.15;
  channelSpiralRingA.rotation.set(Math.PI * 0.36, 0.2, 0.35);

  const channelSpiralRingB = new THREE.Mesh(
    new THREE.TorusGeometry(0.62 * bulk, 0.026, 8, 30),
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  channelSpiralRingB.position.y = 1.38;
  channelSpiralRingB.rotation.set(-Math.PI * 0.34, -0.3, -0.4);

  channelVortex.add(channelInnerRing, channelOuterRing, channelSpiralRingA, channelSpiralRingB);
  root.add(channelVortex);

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = v.hover ? 0.16 : 0;
  root.add(bodyPivot);

  // 1. Articulated Two-Segment Athletic Human Legs + Knee & Ankle Joints
  const thighPts = [
    new THREE.Vector2(0.08 * bulk, -0.44),
    new THREE.Vector2(0.115 * bulk, -0.22),
    new THREE.Vector2(0.135 * bulk, -0.04),
    new THREE.Vector2(0.11 * bulk, 0.04),
  ];
  const shinPts = [
    new THREE.Vector2(0.072 * bulk, -0.44),
    new THREE.Vector2(0.1 * bulk, -0.22),
    new THREE.Vector2(0.095 * bulk, -0.04),
    new THREE.Vector2(0.075 * bulk, 0.0),
  ];
  const thighGeo = new THREE.LatheGeometry(thighPts, 12);
  const shinGeo = new THREE.LatheGeometry(shinPts, 12);

  const makeLeg = (zOffset: number, strideOffset: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(strideOffset, 1.04, zOffset * bulk);
    const thigh = new THREE.Mesh(thighGeo, secondaryMat);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.44, 0);
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.105 * bulk, 10, 8), trimMat);
    knee.position.set(0.03, -0.01, 0);
    knee.scale.set(1.1, 1.15, 0.92);
    const shin = new THREE.Mesh(shinGeo, primaryMat);

    const footPivot = new THREE.Group();
    footPivot.position.set(0, -0.46, 0);
    const bootUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.085 * bulk, 0.1 * bulk, 0.15, 10), secondaryMat);
    bootUpper.position.set(0.01, -0.03, 0);
    const bootToe = new THREE.Mesh(new THREE.SphereGeometry(0.1 * bulk, 10, 8), trimMat);
    bootToe.position.set(0.1, -0.085, 0);
    bootToe.scale.set(1.45, 0.65, 0.92);
    footPivot.add(bootUpper, bootToe);

    kneePivot.add(knee, shin, footPivot);
    legPivot.add(thigh, kneePivot);
    return { legPivot, kneePivot, footPivot };
  };

  const leftLeg = makeLeg(0.16, 0.04);
  const rightLeg = makeLeg(-0.16, -0.04);
  const leftLegPivot = leftLeg.legPivot;
  const leftKneePivot = leftLeg.kneePivot;
  const leftFootPivot = leftLeg.footPivot;
  const rightLegPivot = rightLeg.legPivot;
  const rightKneePivot = rightLeg.kneePivot;
  const rightFootPivot = rightLeg.footPivot;
  bodyPivot.add(leftLegPivot, rightLegPivot);

  // 2. Sculpted Pelvis + Belt + Hanging Tabard Cloth + Hip Holster
  const pelvisPts = [
    new THREE.Vector2(0.16 * bulk, 0),
    new THREE.Vector2(0.22 * bulk, 0.12),
    new THREE.Vector2(0.2 * bulk, 0.24),
  ];
  const pelvis = new THREE.Mesh(new THREE.LatheGeometry(pelvisPts, 14), secondaryMat);
  pelvis.scale.set(0.76, 1, 1.18);
  pelvis.position.y = 0.96;

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.22 * bulk, 0.035, 8, 18), trimMat);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(0.82, 1.18, 1);
  belt.position.y = 1.16;

  const beltBuckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), accentMat);
  beltBuckle.position.set(0.21 * bulk, 1.16, 0);

  const tabard = new THREE.Mesh(new THREE.ConeGeometry(0.15 * bulk, 0.52, 4), primaryMat);
  tabard.rotation.z = Math.PI;
  tabard.scale.set(0.22, 1, 1.1);
  tabard.position.set(0.17 * bulk, 0.92, 0);

  const hipHolster = new THREE.Group();
  hipHolster.position.set(-0.02, 0.96, -0.26 * bulk);
  const sheathMat = makeStdMat('#29201b', { metalness: 0.18, roughness: 0.72 });
  const scabbardBody = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.36, 0.075), sheathMat);
  scabbardBody.rotation.z = 0.28;
  const scabbardMouth = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.092), trimMat);
  scabbardMouth.position.set(0.05, 0.15, 0);
  scabbardMouth.rotation.z = 0.28;
  const thighStrap = new THREE.Mesh(new THREE.TorusGeometry(0.14 * bulk, 0.018, 6, 14), sheathMat);
  thighStrap.rotation.x = Math.PI / 2;
  thighStrap.position.set(0, -0.08, 0.08 * bulk);
  hipHolster.add(scabbardBody, scabbardMouth, thighStrap);

  bodyPivot.add(pelvis, belt, beltBuckle, tabard, hipHolster);

  // 3. Independent Waist Spine Pivot (torsoPivot) for Fluid Torso Twist & Lean
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 1.16, 0);
  bodyPivot.add(torsoPivot);

  const torsoPts = [
    new THREE.Vector2(0.18 * bulk, 0),
    new THREE.Vector2(0.195 * bulk, 0.18),
    new THREE.Vector2(0.265 * bulk, 0.44),
    new THREE.Vector2(0.305 * bulk, 0.64),
    new THREE.Vector2(0.14 * bulk, 0.76),
    new THREE.Vector2(0.095 * bulk, 0.84),
  ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 16), primaryMat);
  torso.scale.set(0.78, 1, 1.18);

  const chestArmor = new THREE.Mesh(new THREE.SphereGeometry(0.27 * bulk, 14, 12), trimMat);
  chestArmor.scale.set(0.85, 0.82, 1.18);
  chestArmor.position.set(0.05, 0.5, 0);

  const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.08 * bulk, 0), accentMat);
  chestCore.position.set(0.27 * bulk, 0.52, 0);

  const makePauldron = (zSide: number) => {
    const pg = new THREE.Group();
    pg.position.set(0, 0.72, zSide * 0.36 * bulk);
    const outer = new THREE.Mesh(
      new THREE.SphereGeometry(0.18 * bulk, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
      trimMat
    );
    outer.rotation.x = zSide * 0.38;
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.15 * bulk, 10, 8), primaryMat);
    inner.position.y = -0.04;
    pg.add(outer, inner);
    return pg;
  };
  torsoPivot.add(torso, chestArmor, chestCore, makePauldron(1), makePauldron(-1));

  // 4. Organic Curved Cloak or Extruded Wyrm/Angel Wings (attached to torsoPivot)
  const cloakGroup = new THREE.Group();
  cloakGroup.position.set(-0.18 * bulk, 0.68, 0);
  const cloakWings: THREE.Object3D[] = [];

  if (v.cloakStyle === 'wings' || v.cloakStyle === 'void_wings') {
    const isWyrm = v.cloakStyle === 'void_wings';
    const wingMat = isWyrm
      ? makeStdMat('#4c1d95', { metalness: 0.2, roughness: 0.45, emissive: v.accent, emissiveIntensity: 0.35, side: THREE.DoubleSide })
      : makeStdMat('#f8fafc', { metalness: 0.35, roughness: 0.3, emissive: v.accent, emissiveIntensity: 0.2, side: THREE.DoubleSide });
    for (const side of [-1, 1]) {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(-0.04, 0, side * 0.14);
      const wingMesh = makeOrganicWingMesh(isWyrm, wingMat, trimMat, accentMat);
      wingMesh.rotation.y = side > 0 ? -Math.PI * 0.36 : Math.PI * 0.36;
      wingMesh.scale.set(side > 0 ? 0.92 : -0.92, 0.95, 1);
      if (side < 0) wingMesh.rotation.y = Math.PI + Math.PI * 0.36;
      wingPivot.add(wingMesh);
      cloakGroup.add(wingPivot);
      cloakWings.push(wingPivot);
    }
  } else if (v.cloakStyle !== 'none') {
    const capeMat =
      v.cloakStyle === 'crimson'
        ? makeStdMat('#991b1b', { roughness: 0.72, side: THREE.DoubleSide })
        : v.cloakStyle === 'ice'
          ? makeStdMat('#164e63', { roughness: 0.45, emissive: '#22d3ee', emissiveIntensity: 0.2, side: THREE.DoubleSide })
          : v.cloakStyle === 'astral'
            ? makeStdMat('#3b0764', { roughness: 0.4, emissive: '#a855f7', emissiveIntensity: 0.25, side: THREE.DoubleSide })
            : makeStdMat('#18181b', { roughness: 0.8, side: THREE.DoubleSide });
    const capeGeo = new THREE.CylinderGeometry(0.24 * bulk, 0.42 * bulk, 1.38, 10, 1, true, Math.PI * 0.65, Math.PI * 0.7);
    const cape = new THREE.Mesh(capeGeo, capeMat);
    cape.position.set(-0.14, -0.64, 0);
    cape.rotation.z = -0.22;
    cloakGroup.add(cape);
    cloakWings.push(cape);
  }
  torsoPivot.add(cloakGroup);

  // 5. Anatomical Neck, Sculpted Human Head & Eyes + Unique 3D Headgear
  const headGroup = new THREE.Group();
  headGroup.position.set(0.03, 1.0, 0);
  const humanHead = buildHumanHeadMesh(skinMat);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), accentMat);
  eyeL.position.set(0.155, 0.02, 0.056);
  const eyeR = eyeL.clone();
  eyeR.position.z = -0.056;
  const headgear = buildHeadgear3D(v.headgear, primaryMat, trimMat, accentMat);
  headGroup.add(humanHead, eyeL, eyeR, headgear);
  torsoPivot.add(headGroup);

  // 6. Dual-Segment Articulated Arms (Shoulder -> Elbow -> Forearm -> Wrist/Hand)
  const makeArm = (zOffset: number) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(0.02, 0.68, zOffset * bulk);
    const bicep = new THREE.Mesh(new THREE.CylinderGeometry(0.088 * bulk, 0.075 * bulk, 0.34, 10), primaryMat);
    bicep.position.y = -0.17;

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, -0.34, 0);
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.076 * bulk, 8, 8), trimMat);
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * bulk, 0.062 * bulk, 0.32, 10), trimMat);
    forearm.position.y = -0.16;
    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.068 * bulk, 8, 8), skinMat);
    fist.position.set(0.01, -0.33, 0);
    fist.scale.set(1.15, 0.9, 0.85);

    elbowPivot.add(elbow, forearm, fist);
    armPivot.add(bicep, elbowPivot);
    return { armPivot, elbowPivot };
  };

  const leftArm = makeArm(0.36);
  const rightArm = makeArm(-0.36);
  const leftArmPivot = leftArm.armPivot;
  const leftElbowPivot = leftArm.elbowPivot;
  const rightArmPivot = rightArm.armPivot;
  const rightElbowPivot = rightArm.elbowPivot;

  const weaponMount = new THREE.Group();
  weaponMount.position.set(0.02, -0.34, 0);

  const weaponHoldSlot = new THREE.Group();
  const weaponMesh = buildWeapon3DMesh(weaponId);
  weaponMesh.scale.setScalar(0.86);
  weaponHoldSlot.add(weaponMesh);
  weaponMount.add(weaponHoldSlot);

  // Weapon Channeling Energy Aura (envelops & charges held Aura weapon prior to release)
  const weaponAuraGroup = new THREE.Group();
  weaponAuraGroup.position.set(0.12, 0, 0);
  weaponAuraGroup.visible = false;

  const weaponChargeOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 14, 12),
    new THREE.MeshBasicMaterial({
      color: v.accent,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const weaponChargeHalo = new THREE.Mesh(
    new THREE.TorusGeometry(0.44, 0.032, 8, 28),
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  weaponChargeHalo.rotation.y = Math.PI / 2;

  const weaponChargeFlare = new THREE.Mesh(
    new THREE.ConeGeometry(0.26, 0.92, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: v.accent,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  weaponChargeFlare.rotation.z = -Math.PI / 2;
  weaponChargeFlare.position.x = 0.24;

  weaponAuraGroup.add(weaponChargeOrb, weaponChargeHalo, weaponChargeFlare);
  weaponMount.add(weaponAuraGroup);

  rightElbowPivot.add(weaponMount);
  const auraTransfer = createAuraTransferEffect(v.accent);
  torsoPivot.add(leftArmPivot, rightArmPivot);
  bodyPivot.add(auraTransfer.group);

  enableShadows(root, true, true);

  return {
    root,
    bodyPivot,
    torsoPivot,
    headGroup,
    leftArmPivot,
    leftElbowPivot,
    rightArmPivot,
    rightElbowPivot,
    weaponMount,
    weaponHoldSlot,
    weaponAuraGroup,
    weaponChargeOrb,
    weaponChargeHalo,
    weaponChargeFlare,
    leftLegPivot,
    leftKneePivot,
    leftFootPivot,
    rightLegPivot,
    rightKneePivot,
    rightFootPivot,
    cloakGroup,
    cloakWings,
    auraRing,
    hipHolster,
    channelVortex,
    channelInnerRing,
    channelOuterRing,
    channelSpiralRingA,
    channelSpiralRingB,
    auraTransfer,
    emissiveMaterials,
    baseEmissiveColors,
    poseState: {
      bodyY: v.hover ? 0.16 : 0,
      bodyZ: 0,
      bodyRy: 0,
      bodyRx: 0,
      torsoRx: 0,
      torsoRy: -0.18,
      torsoRz: 0,
      headRx: 0,
      headRy: 0.14,
      headRz: 0,
      leftLegRz: 0.2,
      leftKneeRz: -0.22,
      leftFootRz: 0.02,
      rightLegRz: -0.22,
      rightKneeRz: -0.18,
      rightFootRz: 0.4,
      leftArmRx: -0.12,
      leftArmRy: 0.2,
      leftArmRz: 0.45,
      leftElbowRz: 1.25,
      rightArmRx: 0.1,
      rightArmRy: -0.15,
      rightArmRz: -0.1,
      rightElbowRz: 0.72,
      weaponRz: -0.35,
      holsterRz: 0,
    },
    lastAnimTime: -1,
    currentWeaponId: weaponId,
    charId,
  };
}

export function setFighterWeapon3D(rig: Fighter3DRig, weaponId: WeaponId): void {
  if (rig.currentWeaponId === weaponId) return;
  while (rig.weaponHoldSlot.children.length > 0) {
    rig.weaponHoldSlot.remove(rig.weaponHoldSlot.children[0]);
  }
  const nextMesh = buildWeapon3DMesh(weaponId);
  nextMesh.scale.setScalar(0.86);
  rig.weaponHoldSlot.add(nextMesh);
  rig.currentWeaponId = weaponId;
}

export function animateFighter3DRig(
  rig: Fighter3DRig,
  opts: {
    time: number;
    facing: 1 | -1;
    aimAngleRad: number;
    aimPull: number;
    throwWindup?: number; // 0..1 dramatic energy gather & whip before release
    throwChargeColor?: string;
    throwSwing: number; // 1..0 follow-through after weapon release
    hideHeldWeapon?: boolean;
    hitFlash: number;
    flourishTimer: number;
    windSpeed?: number;
    isKiller?: boolean;
    hurtKind?: HurtReactionKind;
    hurtProgress?: number; // 0 (impact start) .. 1 (recovered upright)
    walkCycle?: number; // > 0 when actively stepping
  }
): void {
  const def = CHARACTERS[rig.charId];
  const throwStyle = getWeaponThrowStyle(rig.currentWeaponId);
  const breathe = Math.sin(opts.time * 2.5 + (opts.facing === 1 ? 0 : 1.4));
  const breatheSubtle = Math.sin(opts.time * 1.25 + (opts.facing === 1 ? 0.5 : 2.1));
  const hoverOffset = def.visual.hover ? Math.sin(opts.time * 3.0) * 0.12 + 0.16 : 0;

  const dt =
    rig.lastAnimTime < 0
      ? 0.016
      : THREE.MathUtils.clamp(opts.time - rig.lastAnimTime, 0.001, 0.05);
  rig.lastAnimTime = opts.time;

  rig.root.scale.x = opts.facing;

  const hurtKind = opts.hurtKind ?? 'none';
  const hp = THREE.MathUtils.clamp(opts.hurtProgress ?? 0, 0, 1);
  const windup = THREE.MathUtils.clamp(opts.throwWindup ?? 0, 0, 1);

  // Knife / kunai / shuriken start inside hip holster until hand lifts from sheath (w >= 0.22)
  const sheathedDraw = throwStyle === 'knife' && windup > 0 && windup < 0.22;
  rig.weaponHoldSlot.visible = !opts.hideHeldWeapon && !sheathedDraw;

  // Compute target athletic joint pose in proper anatomical hierarchy
  // Coordinate reference (+X = facing enemy, +Y = up, +Z = left side, -Z = right/weapon side):
  // - Arm/Leg hanging (-Y): +rz = swing FORWARD (+X), -rz = swing BACKWARD (-X), +PI = straight UP
  // - Knee (+shin hanging): -rz = bend knee BACKWARD (anatomical)
  // - Elbow (+forearm hanging): +rz = bend elbow FORWARD/UP (anatomical)
  // - Torso (+Y spine): -rz = lean FORWARD (+X), +rz = arch BACK (-X), -ry = coil right shoulder back
  const target: FighterJointPose = {
    bodyY: hoverOffset - 0.03 + breathe * 0.018,
    bodyZ: 0,
    bodyRy: 0.12 + breatheSubtle * 0.03,
    bodyRx: 0,
    torsoRx: 0,
    torsoRy: -0.22 + breatheSubtle * 0.05,
    torsoRz: -0.05 + breathe * 0.025,
    headRx: 0,
    headRy: 0.12 - breatheSubtle * 0.04,
    headRz: breathe * 0.02,
    leftLegRz: 0.22 + breathe * 0.015,
    leftKneeRz: -0.26 - breathe * 0.03,
    leftFootRz: 0.04 + breathe * 0.015,
    rightLegRz: -0.24 - breathe * 0.015,
    rightKneeRz: -0.18 - breathe * 0.02,
    rightFootRz: 0.42 + breathe * 0.035,
    leftArmRx: -0.14,
    leftArmRy: 0.24,
    leftArmRz: 0.46 + breathe * 0.04,
    leftElbowRz: 1.28 + breathe * 0.06,
    rightArmRx: 0.1,
    rightArmRy: -0.14,
    rightArmRz: -0.14 - breathe * 0.04,
    rightElbowRz: 0.78 + breathe * 0.05,
    weaponRz: -0.36,
    holsterRz: 0,
  };

  let bodyAura = 0;
  let transferIntensity = 0;
  let weaponCharge = 0;
  let dampRate = 12;

  if (hurtKind !== 'none' && hp < 1) {
    dampRate = 24;
    if (hurtKind === 'stagger') {
      const snap = Math.sin(hp * Math.PI);
      const stumble = Math.sin(hp * Math.PI * 2);
      target.bodyY = hoverOffset + snap * 0.04;
      target.bodyZ = snap * 0.26;
      target.bodyRy = -0.35 * snap;
      target.torsoRz = snap * 0.42;
      target.torsoRy = -0.32 * snap;
      target.headRz = snap * 0.28;
      target.leftArmRz = 0.95 * snap + 0.35;
      target.leftArmRx = -0.38 * snap;
      target.leftElbowRz = 0.55;
      target.rightArmRz = 0.65 * snap - 0.3;
      target.rightArmRx = 0.42 * snap;
      target.rightElbowRz = 0.45;
      target.leftLegRz = -0.28 * snap + stumble * 0.18;
      target.leftKneeRz = -0.42 * snap;
      target.rightLegRz = 0.32 * snap - stumble * 0.18;
      target.rightKneeRz = -0.35 * snap;
    } else if (hurtKind === 'knockdown') {
      if (hp < 0.34) {
        const t = hp / 0.34;
        const ease = 1 - Math.pow(1 - t, 2);
        target.bodyY = hoverOffset + Math.sin(t * Math.PI) * 0.18 - ease * 0.14;
        target.bodyZ = ease * 1.46;
        target.torsoRz = 0.35 * ease;
        target.headRz = ease * 0.25;
        target.rightArmRz = 1.25 * ease;
        target.rightElbowRz = 0.35;
        target.leftArmRz = 1.45 * ease;
        target.leftElbowRz = 0.35;
        target.leftLegRz = 0.55 * ease;
        target.leftKneeRz = -0.55 * ease;
        target.rightLegRz = 0.25 * ease;
        target.rightKneeRz = -0.35 * ease;
      } else if (hp < 0.64) {
        const wince = Math.sin((hp - 0.34) * 28) * 0.04;
        target.bodyY = 0.22;
        target.bodyZ = 1.46 + wince;
        target.torsoRz = 0.2;
        target.headRz = -0.38;
        target.rightArmRz = 0.95;
        target.rightElbowRz = 0.9;
        target.leftArmRz = 1.2;
        target.leftElbowRz = 0.85;
        target.leftLegRz = 0.35;
        target.leftKneeRz = -0.45;
        target.rightLegRz = 0.15;
        target.rightKneeRz = -0.25;
      } else {
        const t = (hp - 0.64) / 0.36;
        const smooth = t * t * (3 - 2 * t);
        const pushArch = Math.sin(t * Math.PI);
        target.bodyY = THREE.MathUtils.lerp(0.22, hoverOffset - 0.03, smooth);
        target.bodyZ = THREE.MathUtils.lerp(1.46, 0, smooth);
        target.torsoRz = THREE.MathUtils.lerp(0.2, -0.32 * pushArch, smooth);
        target.headRz = THREE.MathUtils.lerp(-0.38, 0, smooth);
        target.rightArmRz = THREE.MathUtils.lerp(0.95, 0.2, smooth) + pushArch * 0.5;
        target.rightElbowRz = THREE.MathUtils.lerp(0.9, 0.78, smooth);
        target.leftArmRz = THREE.MathUtils.lerp(1.2, 0.46, smooth) + pushArch * 0.45;
        target.leftElbowRz = THREE.MathUtils.lerp(0.85, 1.28, smooth);
        target.leftLegRz = 0.45 * pushArch + 0.22;
        target.leftKneeRz = -0.75 * pushArch - 0.26;
        target.rightLegRz = -0.24 - 0.25 * pushArch;
        target.rightKneeRz = -0.45 * pushArch - 0.18;
      }
    } else {
      if (hp < 0.48) {
        const t = hp / 0.48;
        const tuck = Math.sin(t * Math.PI);
        target.bodyY = hoverOffset + 0.38 * tuck;
        target.bodyZ = t * (Math.PI * 2 + 1.46);
        target.torsoRz = -0.35 * tuck;
        target.headRz = 0.25 * tuck;
        target.rightArmRz = 1.4 * tuck;
        target.rightElbowRz = 1.15 * tuck;
        target.leftArmRz = 1.55 * tuck;
        target.leftElbowRz = 1.25 * tuck;
        target.leftLegRz = 0.9 * tuck;
        target.leftKneeRz = -1.35 * tuck;
        target.rightLegRz = 0.75 * tuck;
        target.rightKneeRz = -1.25 * tuck;
      } else if (hp < 0.72) {
        const bounce = Math.abs(Math.sin(((hp - 0.48) / 0.24) * Math.PI)) * 0.1;
        target.bodyY = 0.22 + bounce;
        target.bodyZ = 1.46;
        target.headRz = -0.35;
        target.rightArmRz = 1.05;
        target.rightElbowRz = 0.85;
        target.leftArmRz = 1.25;
        target.leftElbowRz = 0.85;
        target.leftLegRz = 0.3;
        target.leftKneeRz = -0.4;
        target.rightLegRz = 0.15;
        target.rightKneeRz = -0.25;
      } else {
        const t = (hp - 0.72) / 0.28;
        const smooth = t * t * (3 - 2 * t);
        const pushArch = Math.sin(t * Math.PI);
        target.bodyY = THREE.MathUtils.lerp(0.22, hoverOffset - 0.03, smooth);
        target.bodyZ = THREE.MathUtils.lerp(1.46, 0, smooth);
        target.torsoRz = -0.32 * pushArch;
        target.headRz = THREE.MathUtils.lerp(-0.35, 0, smooth);
        target.rightArmRz = THREE.MathUtils.lerp(1.05, -0.14, smooth);
        target.leftArmRz = THREE.MathUtils.lerp(1.25, 0.46, smooth);
        target.leftLegRz = 0.45 * pushArch + 0.22;
        target.leftKneeRz = -0.75 * pushArch - 0.26;
        target.rightLegRz = -0.24;
        target.rightKneeRz = -0.4 * pushArch - 0.18;
      }
    }
  } else if (windup > 0) {
    // High-responsiveness tracking during kinetic windup & snap
    dampRate = 28;
    if (throwStyle === 'spear') {
      // JAVELIN / TRIDENT KINETIC CHAIN:
      // 1) Sideways athletic coil & sighting guide arm aiming at target
      // 2) Spear drawn back overhead (+3.88 rad) with bent elbow (+1.12), tip locked at aimAngleRad
      // 3) Plant front foot -> hips snap -> chest whips -> shoulder drives OVERHAND (+3.88 -> +1.15) -> elbow extends!
      if (windup < 0.7) {
        const t = windup / 0.7;
        const ease = 1 - Math.pow(1 - t, 2.6);

        target.bodyY = hoverOffset - 0.12 * ease;
        target.bodyRy = THREE.MathUtils.lerp(0.12, -0.48, ease);
        target.bodyZ = 0.08 * ease;
        target.torsoRy = THREE.MathUtils.lerp(-0.22, -0.68, ease);
        target.torsoRz = 0.26 * ease;
        target.torsoRx = 0.1 * ease;
        target.headRy = 0.92 * ease;
        target.headRz = opts.aimAngleRad * 0.28 * ease;

        target.leftLegRz = 0.48 * ease + 0.12;
        target.leftKneeRz = -0.45 * ease - 0.12;
        target.leftFootRz = 0.02;
        target.rightLegRz = -0.52 * ease - 0.1;
        target.rightKneeRz = -0.42 * ease - 0.1;
        target.rightFootRz = 0.82 * ease + 0.2;

        // Left arm sights straight along throw vector
        target.leftArmRz = THREE.MathUtils.lerp(0.46, 1.48 + opts.aimAngleRad * 0.75, ease);
        target.leftArmRy = 0.35 * ease;
        target.leftElbowRz = THREE.MathUtils.lerp(1.28, 0.12, ease);

        // Right arm sweeps UP OVERHEAD behind shoulder (+3.88 rad = past PI!) with elbow cocked (+1.12)
        target.rightArmRz = THREE.MathUtils.lerp(-0.14, 3.88, ease);
        target.rightArmRx = 0.24 * ease;
        target.rightArmRy = -0.18 * ease;
        target.rightElbowRz = THREE.MathUtils.lerp(0.78, 1.12, ease);
        target.weaponRz =
          opts.aimAngleRad -
          (target.torsoRz + target.rightArmRz + target.rightElbowRz) * ease -
          (1 - ease) * 0.36;
      } else {
        const u = (windup - 0.7) / 0.3;
        const hipDrive = smoothstep01(0.0, 0.55, u);
        const armWhip = smoothstep01(0.18, 0.96, u);

        target.bodyY = hoverOffset + THREE.MathUtils.lerp(-0.12, 0.01, hipDrive);
        target.bodyRy = THREE.MathUtils.lerp(-0.48, 0.34, hipDrive);
        target.bodyZ = THREE.MathUtils.lerp(0.08, -0.06, hipDrive);
        target.torsoRy = THREE.MathUtils.lerp(-0.68, 0.48, armWhip);
        target.torsoRz = THREE.MathUtils.lerp(0.26, -0.32, armWhip);
        target.torsoRx = THREE.MathUtils.lerp(0.1, -0.08, armWhip);
        target.headRy = THREE.MathUtils.lerp(0.92, -0.36, armWhip);
        target.headRz = opts.aimAngleRad * 0.34;

        // Front leg locks firmly into block, back leg extends & pivots toe
        target.leftLegRz = THREE.MathUtils.lerp(0.6, 0.42, hipDrive);
        target.leftKneeRz = THREE.MathUtils.lerp(-0.57, -0.18, hipDrive);
        target.leftFootRz = -0.24 * hipDrive;
        target.rightLegRz = THREE.MathUtils.lerp(-0.62, -0.48, hipDrive);
        target.rightKneeRz = THREE.MathUtils.lerp(-0.52, -0.2, hipDrive);
        target.rightFootRz = THREE.MathUtils.lerp(1.02, 0.68, hipDrive);

        // Left arm pulls down/back to chest to accelerate torso torque
        target.leftArmRz = THREE.MathUtils.lerp(1.48 + opts.aimAngleRad * 0.75, -0.45, armWhip);
        target.leftArmRx = -0.25 * armWhip;
        target.leftElbowRz = THREE.MathUtils.lerp(0.12, 1.45, armWhip);

        // OVERHAND WHIP (+3.88 -> +PI -> +1.18) with delayed explosive elbow snap!
        const elbowSnap = smoothstep01(0.28, 0.88, u);
        target.rightArmRz = THREE.MathUtils.lerp(3.88, 1.18 + opts.aimAngleRad * 0.25, armWhip);
        target.rightArmRx = THREE.MathUtils.lerp(0.24, 0.06, armWhip);
        target.rightArmRy = THREE.MathUtils.lerp(-0.18, 0.28, armWhip);
        target.rightElbowRz = THREE.MathUtils.lerp(1.12, 0.08, elbowSnap);
        target.weaponRz =
          opts.aimAngleRad - (target.torsoRz + target.rightArmRz + target.rightElbowRz);
      }
    } else if (throwStyle === 'knife') {
      // KNIFE / KUNAI / SHURIKEN:
      // 1) Reach smoothly onto hip scabbard -> draw blade cleanly from holster
      // 2) Abduct arm outward & cock behind cheek/ear with tight elbow bend
      // 3) Cross-body whip + wrist snap!
      if (windup < 0.34) {
        const t = windup / 0.34;
        const reach = Math.sin(t * Math.PI * 0.5);
        const draw = smoothstep01(0.55, 1.0, t);

        target.bodyY = hoverOffset - 0.12 * reach;
        target.bodyRy = -0.18 * reach;
        target.torsoRy = -0.35 * reach;
        target.torsoRz = -0.18 * reach;
        target.torsoRx = 0.14 * reach;
        target.headRy = 0.38 * reach;
        target.headRz = 0.08 * reach;
        target.holsterRz = 0.24 * Math.sin(t * Math.PI);

        target.leftLegRz = 0.28 * reach + 0.14;
        target.leftKneeRz = -0.38 * reach - 0.2;
        target.rightLegRz = -0.3 * reach - 0.14;
        target.rightKneeRz = -0.34 * reach - 0.16;

        // Hand reaches directly to hip holster, then lifts clear outward (+rx)
        target.rightArmRz = THREE.MathUtils.lerp(-0.14, -0.38, reach) + draw * 0.85;
        target.rightArmRx = 0.32 * reach;
        target.rightArmRy = -0.28 * reach;
        target.rightElbowRz = THREE.MathUtils.lerp(0.78, 0.42, reach) + draw * 0.95;
        target.leftArmRz = 0.65 * reach;
        target.leftElbowRz = 1.35;
        target.weaponRz = -0.55 * reach;
      } else if (windup < 0.7) {
        const t = (windup - 0.34) / 0.36;
        const ease = 1 - Math.pow(1 - t, 2.5);

        target.bodyY = hoverOffset + THREE.MathUtils.lerp(-0.12, -0.07, ease);
        target.bodyRy = THREE.MathUtils.lerp(-0.18, -0.36, ease);
        target.torsoRy = THREE.MathUtils.lerp(-0.35, -0.68, ease);
        target.torsoRz = THREE.MathUtils.lerp(-0.18, 0.18, ease);
        target.torsoRx = THREE.MathUtils.lerp(0.14, 0.08, ease);
        target.headRy = THREE.MathUtils.lerp(0.38, 0.82, ease);
        target.headRz = opts.aimAngleRad * 0.26;

        target.leftLegRz = 0.44;
        target.leftKneeRz = -0.52;
        target.rightLegRz = -0.44;
        target.rightKneeRz = -0.45;
        target.rightFootRz = 0.85;

        target.leftArmRz = THREE.MathUtils.lerp(0.65, 1.35 + opts.aimAngleRad * 0.45, ease);
        target.leftElbowRz = THREE.MathUtils.lerp(1.35, 0.35, ease);

        // Cocked up beside ear/shoulder (+3.45 rad) with tight elbow (+1.65)
        target.rightArmRz = THREE.MathUtils.lerp(0.47, 3.45, ease);
        target.rightArmRx = THREE.MathUtils.lerp(0.32, 0.48, ease);
        target.rightArmRy = THREE.MathUtils.lerp(-0.28, -0.35, ease);
        target.rightElbowRz = THREE.MathUtils.lerp(1.37, 1.65, ease);
        target.weaponRz = THREE.MathUtils.lerp(-0.55, 0.42, ease);
      } else {
        const u = (windup - 0.7) / 0.3;
        const snap = smoothstep01(0.0, 1.0, u);
        const elbowSnap = smoothstep01(0.18, 0.82, u);
        const wristFlick = smoothstep01(0.45, 1.0, u);

        target.bodyY = hoverOffset + THREE.MathUtils.lerp(-0.07, 0.01, snap);
        target.bodyRy = THREE.MathUtils.lerp(-0.36, 0.38, snap);
        target.torsoRy = THREE.MathUtils.lerp(-0.68, 0.56, snap);
        target.torsoRz = THREE.MathUtils.lerp(0.18, -0.26, snap);
        target.torsoRx = THREE.MathUtils.lerp(0.08, -0.1, snap);
        target.headRy = THREE.MathUtils.lerp(0.82, -0.52, snap);
        target.headRz = opts.aimAngleRad * 0.32;

        target.leftLegRz = THREE.MathUtils.lerp(0.44, 0.32, snap);
        target.leftKneeRz = THREE.MathUtils.lerp(-0.52, -0.2, snap);
        target.rightLegRz = THREE.MathUtils.lerp(-0.44, -0.36, snap);
        target.rightKneeRz = THREE.MathUtils.lerp(-0.45, -0.2, snap);

        target.leftArmRz = THREE.MathUtils.lerp(1.35 + opts.aimAngleRad * 0.45, -0.4, snap);
        target.leftElbowRz = THREE.MathUtils.lerp(0.35, 1.4, snap);

        // Whip over & across (+3.45 -> +1.15) with crisp forearm extension + wrist snap
        target.rightArmRz = THREE.MathUtils.lerp(3.45, 1.15 + opts.aimAngleRad * 0.25, snap);
        target.rightArmRx = THREE.MathUtils.lerp(0.48, -0.16, snap);
        target.rightArmRy = THREE.MathUtils.lerp(-0.35, 0.36, snap);
        target.rightElbowRz = THREE.MathUtils.lerp(1.65, 0.1, elbowSnap);
        target.weaponRz = THREE.MathUtils.lerp(0.42, -0.68, wristFlick);
      }
    } else if (throwStyle === 'heavy') {
      // HEAVY AXE / SCYTHE / CHAKRAM:
      // Wide athletic abduction sweep (+rx) behind shoulder -> explosive torso torque heave!
      if (windup < 0.68) {
        const t = windup / 0.68;
        const ease = 1 - Math.pow(1 - t, 2.8);

        target.bodyY = hoverOffset - 0.18 * ease;
        target.bodyRy = THREE.MathUtils.lerp(0.12, -0.58, ease);
        target.bodyZ = 0.08 * ease;
        target.torsoRy = THREE.MathUtils.lerp(-0.22, -0.92, ease);
        target.torsoRz = 0.32 * ease;
        target.torsoRx = 0.16 * ease;
        target.headRy = 0.96 * ease;
        target.headRz = opts.aimAngleRad * 0.2;

        target.leftLegRz = 0.5 * ease + 0.15;
        target.leftKneeRz = -0.62 * ease - 0.2;
        target.rightLegRz = -0.52 * ease - 0.15;
        target.rightKneeRz = -0.54 * ease - 0.18;
        target.rightFootRz = 0.95 * ease + 0.25;

        target.leftArmRz = 1.1 * ease + 0.2;
        target.leftArmRx = -0.28 * ease;
        target.leftElbowRz = THREE.MathUtils.lerp(1.28, 0.45, ease);

        // Wide abducted arm sweeping out & back (+rx = 0.95 keeps axe clear of body!)
        target.rightArmRz = THREE.MathUtils.lerp(-0.14, 4.05, ease);
        target.rightArmRx = 0.85 * ease;
        target.rightArmRy = -0.45 * ease;
        target.rightElbowRz = THREE.MathUtils.lerp(0.78, 0.52, ease);
        target.weaponRz = -0.42 * ease;
      } else {
        const u = (windup - 0.68) / 0.32;
        const hipWhip = smoothstep01(0.0, 0.6, u);
        const heave = smoothstep01(0.15, 0.98, u);

        target.bodyY = hoverOffset + THREE.MathUtils.lerp(-0.18, 0.06, hipWhip);
        target.bodyRy = THREE.MathUtils.lerp(-0.58, 0.48, hipWhip);
        target.bodyZ = THREE.MathUtils.lerp(0.08, -0.08, hipWhip);
        target.torsoRy = THREE.MathUtils.lerp(-0.92, 0.68, heave);
        target.torsoRz = THREE.MathUtils.lerp(0.32, -0.34, heave);
        target.torsoRx = THREE.MathUtils.lerp(0.16, -0.14, heave);
        target.headRy = THREE.MathUtils.lerp(0.96, -0.65, heave);

        target.leftLegRz = THREE.MathUtils.lerp(0.65, 0.38, hipWhip);
        target.leftKneeRz = THREE.MathUtils.lerp(-0.82, -0.22, hipWhip);
        target.rightLegRz = THREE.MathUtils.lerp(-0.67, -0.45, hipWhip);
        target.rightKneeRz = THREE.MathUtils.lerp(-0.72, -0.24, hipWhip);

        target.leftArmRz = THREE.MathUtils.lerp(1.3, -0.58, heave);
        target.leftElbowRz = THREE.MathUtils.lerp(0.45, 1.35, heave);

        // Sweeps over the top in a big diagonal arc (+4.05 -> +1.05) with full extension
        target.rightArmRz = THREE.MathUtils.lerp(4.05, 1.05 + opts.aimAngleRad * 0.25, heave);
        target.rightArmRx = THREE.MathUtils.lerp(0.85, -0.22, heave);
        target.rightArmRy = THREE.MathUtils.lerp(-0.45, 0.48, heave);
        target.rightElbowRz = THREE.MathUtils.lerp(0.52, 0.14, smoothstep01(0.2, 0.85, u));
        target.weaponRz = THREE.MathUtils.lerp(-0.42, 0.18, heave);
      }
    } else if (throwStyle === 'ordnance') {
      // ORDNANCE / GRENADE / LAUNCHER: Braced athletic shot-put / tactical lob
      if (windup < 0.66) {
        const t = windup / 0.66;
        const brace = 1 - Math.pow(1 - t, 2.8);

        target.bodyY = hoverOffset - 0.11 * brace;
        target.bodyRy = THREE.MathUtils.lerp(0.12, -0.28, brace);
        target.torsoRy = THREE.MathUtils.lerp(-0.22, -0.46, brace);
        target.torsoRz = 0.2 * brace;
        target.headRy = 0.42 * brace;
        target.headRz = opts.aimAngleRad * 0.3 * brace;

        target.leftLegRz = 0.38 * brace + 0.15;
        target.leftKneeRz = -0.44 * brace - 0.18;
        target.rightLegRz = -0.38 * brace - 0.16;
        target.rightKneeRz = -0.38 * brace - 0.16;
        target.rightFootRz = 0.72 * brace + 0.24;

        target.leftArmRz = THREE.MathUtils.lerp(0.46, 1.28 + opts.aimAngleRad * 0.55, brace);
        target.leftElbowRz = THREE.MathUtils.lerp(1.28, 0.32, brace);

        // Cocked near right shoulder/chin (+2.85 rad, elbow tightly bent +1.72)
        target.rightArmRz = THREE.MathUtils.lerp(-0.14, 2.85, brace);
        target.rightArmRx = 0.26 * brace;
        target.rightElbowRz = THREE.MathUtils.lerp(0.78, 1.72, brace);
        target.weaponRz = opts.aimAngleRad - (target.rightArmRz + target.rightElbowRz) * brace - (1 - brace) * 0.36;
      } else {
        const u = (windup - 0.66) / 0.34;
        const punch = smoothstep01(0.0, 1.0, u);
        const ext = smoothstep01(0.15, 0.88, u);

        target.bodyY = hoverOffset + THREE.MathUtils.lerp(-0.11, 0.02, punch);
        target.bodyRy = THREE.MathUtils.lerp(-0.28, 0.28, punch);
        target.torsoRy = THREE.MathUtils.lerp(-0.46, 0.32, punch);
        target.torsoRz = THREE.MathUtils.lerp(0.2, -0.24, punch);
        target.headRy = THREE.MathUtils.lerp(0.42, -0.22, punch);
        target.headRz = opts.aimAngleRad * 0.28;

        target.leftLegRz = THREE.MathUtils.lerp(0.53, 0.36, punch);
        target.leftKneeRz = THREE.MathUtils.lerp(-0.62, -0.22, punch);
        target.rightLegRz = THREE.MathUtils.lerp(-0.54, -0.4, punch);
        target.rightKneeRz = THREE.MathUtils.lerp(-0.54, -0.22, punch);

        target.leftArmRz = THREE.MathUtils.lerp(1.28 + opts.aimAngleRad * 0.55, -0.28, punch);
        target.leftElbowRz = THREE.MathUtils.lerp(0.32, 1.25, punch);

        target.rightArmRz = THREE.MathUtils.lerp(2.85, 1.38 + opts.aimAngleRad * 0.35, punch);
        target.rightArmRx = THREE.MathUtils.lerp(0.26, 0.04, punch);
        target.rightElbowRz = THREE.MathUtils.lerp(1.72, 0.12, ext);
        target.weaponRz = THREE.MathUtils.lerp(0.05, -0.24, punch);
      }
    } else {
      // AURA / ORB / SPELL THROW: Deep chi gather -> coil behind chest/shoulder -> forceful palm surge!
      bodyAura =
        smoothstep01(0.0, 0.28, windup) * (0.7 - 0.46 * smoothstep01(0.55, 0.94, windup));
      transferIntensity =
        smoothstep01(0.14, 0.36, windup) * (0.75 - 0.75 * smoothstep01(0.8, 0.96, windup));
      weaponCharge = 0.1 + smoothstep01(0.24, 0.8, windup) * 0.75;

      if (windup < 0.74) {
        const t = windup / 0.74;
        const ease = 1 - Math.pow(1 - t, 2.6);
        const gatherHands = Math.sin(Math.min(1, t * 1.15) * Math.PI);

        target.bodyY = hoverOffset - 0.2 * ease;
        target.bodyRy = THREE.MathUtils.lerp(0.12, -0.38, ease);
        target.torsoRy = THREE.MathUtils.lerp(-0.22, -0.58, ease);
        target.torsoRz = 0.24 * ease - gatherHands * 0.18;
        target.headRy = 0.54 * ease;
        target.headRz = opts.aimAngleRad * 0.22 * ease;

        target.leftLegRz = 0.45 * ease + 0.15;
        target.leftKneeRz = -0.6 * ease - 0.2;
        target.rightLegRz = -0.46 * ease - 0.16;
        target.rightKneeRz = -0.56 * ease - 0.18;
        target.rightFootRz = 0.92 * ease + 0.22;

        // Hands pull into chest core during peak gather then draw up to launch pose (+3.42 rad)
        target.leftArmRz = 1.05 * ease + opts.aimAngleRad * 0.35;
        target.leftArmRx = -0.28 * gatherHands;
        target.leftArmRy = 0.48 * ease;
        target.leftElbowRz = 1.45 * gatherHands + 0.45;

        target.rightArmRz = THREE.MathUtils.lerp(-0.14, 3.42, ease);
        target.rightArmRx = 0.25 * ease - 0.32 * gatherHands;
        target.rightArmRy = -0.35 * ease;
        target.rightElbowRz = 1.38 + gatherHands * 0.42;
        target.weaponRz = -0.25 * ease;
      } else {
        const u = (windup - 0.74) / 0.26;
        const surge = smoothstep01(0.0, 1.0, u);
        const ext = smoothstep01(0.14, 0.85, u);

        target.bodyY = hoverOffset + THREE.MathUtils.lerp(-0.2, 0.04, surge);
        target.bodyRy = THREE.MathUtils.lerp(-0.38, 0.36, surge);
        target.torsoRy = THREE.MathUtils.lerp(-0.58, 0.48, surge);
        target.torsoRz = THREE.MathUtils.lerp(0.24, -0.28, surge);
        target.headRy = THREE.MathUtils.lerp(0.54, -0.34, surge);
        target.headRz = opts.aimAngleRad * 0.28;

        target.leftLegRz = THREE.MathUtils.lerp(0.6, 0.38, surge);
        target.leftKneeRz = THREE.MathUtils.lerp(-0.8, -0.22, surge);
        target.rightLegRz = THREE.MathUtils.lerp(-0.62, -0.44, surge);
        target.rightKneeRz = THREE.MathUtils.lerp(-0.74, -0.22, surge);

        target.leftArmRz = THREE.MathUtils.lerp(1.05 + opts.aimAngleRad * 0.35, -0.38, surge);
        target.leftElbowRz = THREE.MathUtils.lerp(0.65, 1.32, surge);

        target.rightArmRz = THREE.MathUtils.lerp(3.42, 1.32 + opts.aimAngleRad * 0.35, surge);
        target.rightArmRx = THREE.MathUtils.lerp(0.25, -0.08, surge);
        target.rightArmRy = THREE.MathUtils.lerp(-0.35, 0.32, surge);
        target.rightElbowRz = THREE.MathUtils.lerp(1.48, 0.08, ext);
        target.weaponRz = THREE.MathUtils.lerp(-0.25, 0.14, surge);
      }
    }
  } else if (opts.flourishTimer > 0) {
    dampRate = 18;
    const p = 1 - Math.min(1, opts.flourishTimer / 0.65);
    const arc = Math.sin(p * Math.PI);
    target.bodyY = hoverOffset + arc * 0.22;
    target.bodyRy = Math.sin(p * Math.PI * 2) * 0.55;
    target.torsoRy = Math.sin(p * Math.PI * 2) * 0.45;
    target.leftKneeRz = -0.35 * arc - 0.22;
    target.rightKneeRz = -0.35 * arc - 0.18;
    target.rightArmRz = 1.65 * arc;
    target.rightElbowRz = 0.65;
    target.leftArmRz = 0.85 * arc + 0.4;
  } else if (opts.walkCycle && opts.walkCycle > 0) {
    dampRate = 22;
    const ph = opts.walkCycle * Math.PI * 4;
    const stride = Math.sin(ph) * 0.48;
    const liftL = Math.max(0, Math.cos(ph));
    const liftR = Math.max(0, -Math.cos(ph));
    target.bodyY = hoverOffset - 0.05 + Math.abs(Math.sin(ph)) * 0.08;
    target.torsoRy = -stride * 0.35;
    target.torsoRz = -0.1;
    target.headRy = stride * 0.2;

    target.leftLegRz = stride;
    target.leftKneeRz = -0.18 - liftL * 0.58;
    target.leftFootRz = -stride * 0.35;
    target.rightLegRz = -stride;
    target.rightKneeRz = -0.18 - liftR * 0.58;
    target.rightFootRz = stride * 0.35;

    target.leftArmRz = 0.36 - stride * 0.72;
    target.leftElbowRz = 1.15 - stride * 0.28;
    target.rightArmRz = -0.1 + stride * 0.65;
    target.rightElbowRz = 0.85 + stride * 0.25;
  } else if (opts.throwSwing > 0) {
    dampRate = 14;
    const f = opts.throwSwing;
    const smoothF = f * f * (3 - 2 * f);
    target.bodyRy = THREE.MathUtils.lerp(0.12, 0.36, smoothF);
    target.torsoRy = THREE.MathUtils.lerp(-0.22, throwStyle === 'heavy' ? 0.62 : 0.45, smoothF);
    target.torsoRz = THREE.MathUtils.lerp(-0.05, -0.28, smoothF);
    target.headRy = THREE.MathUtils.lerp(0.12, -0.35, smoothF);
    target.leftLegRz = THREE.MathUtils.lerp(0.22, 0.36, smoothF);
    target.leftKneeRz = THREE.MathUtils.lerp(-0.26, -0.2, smoothF);
    target.rightLegRz = THREE.MathUtils.lerp(-0.24, -0.44, smoothF);
    target.rightKneeRz = THREE.MathUtils.lerp(-0.18, -0.22, smoothF);

    target.rightArmRz = THREE.MathUtils.lerp(-0.14, 1.12 + opts.aimAngleRad * 0.24, smoothF);
    target.rightArmRy = THREE.MathUtils.lerp(-0.14, 0.32, smoothF);
    target.rightElbowRz = THREE.MathUtils.lerp(0.78, 0.14, smoothF);
    target.leftArmRz = THREE.MathUtils.lerp(0.46, -0.42, smoothF);
    target.leftElbowRz = THREE.MathUtils.lerp(1.28, 1.38, smoothF);
    if (throwStyle === 'aura') {
      weaponCharge = smoothF * 0.22;
      bodyAura = smoothF * 0.12;
    }
  } else if (opts.aimPull > 0) {
    dampRate = 16;
    const pull = THREE.MathUtils.clamp(opts.aimPull, 0, 1);
    target.bodyY = hoverOffset - 0.03 - 0.1 * pull;
    target.bodyRy = THREE.MathUtils.lerp(0.12, -0.34, pull);
    target.torsoRy = THREE.MathUtils.lerp(-0.22, throwStyle === 'spear' ? -0.58 : -0.44, pull);
    target.torsoRz = THREE.MathUtils.lerp(-0.05, 0.16, pull);
    target.headRy = THREE.MathUtils.lerp(0.12, 0.56, pull);
    target.headRz = opts.aimAngleRad * 0.3 * pull;

    target.leftLegRz = 0.22 + 0.22 * pull;
    target.leftKneeRz = -0.26 - 0.24 * pull;
    target.rightLegRz = -0.24 - 0.22 * pull;
    target.rightKneeRz = -0.18 - 0.28 * pull;
    target.rightFootRz = 0.42 + 0.42 * pull;

    target.leftArmRz = THREE.MathUtils.lerp(0.46, 1.25 + opts.aimAngleRad * 0.6, pull);
    target.leftElbowRz = THREE.MathUtils.lerp(1.28, 0.22, pull);

    if (throwStyle === 'spear') {
      target.rightArmRz = THREE.MathUtils.lerp(-0.14, 3.55, pull);
      target.rightArmRx = 0.22 * pull;
      target.rightElbowRz = THREE.MathUtils.lerp(0.78, 1.15, pull);
      target.weaponRz =
        opts.aimAngleRad -
        (target.torsoRz + target.rightArmRz + target.rightElbowRz) * pull -
        (1 - pull) * 0.36;
    } else if (throwStyle === 'knife') {
      target.rightArmRz = THREE.MathUtils.lerp(-0.14, -0.32, pull);
      target.rightArmRx = 0.26 * pull;
      target.rightElbowRz = THREE.MathUtils.lerp(0.78, 0.5, pull);
    } else if (throwStyle === 'heavy') {
      target.rightArmRz = THREE.MathUtils.lerp(-0.14, 3.6, pull);
      target.rightArmRx = 0.72 * pull;
      target.rightElbowRz = THREE.MathUtils.lerp(0.78, 0.55, pull);
    } else {
      target.rightArmRz = THREE.MathUtils.lerp(-0.14, 2.95, pull);
      target.rightArmRx = 0.22 * pull;
      target.rightElbowRz = THREE.MathUtils.lerp(0.78, 1.48, pull);
    }

    if (throwStyle === 'aura') {
      bodyAura = pull * 0.2;
      weaponCharge = pull * 0.18;
    }
  }

  // Smoothly damp current rig joint state toward target pose for silky, natural inertia
  const p = rig.poseState;
  const d = (cur: number, nxt: number) => THREE.MathUtils.damp(cur, nxt, dampRate, dt);
  p.bodyY = d(p.bodyY, target.bodyY);
  p.bodyZ = d(p.bodyZ, target.bodyZ);
  p.bodyRy = d(p.bodyRy, target.bodyRy);
  p.bodyRx = d(p.bodyRx, target.bodyRx);
  p.torsoRx = d(p.torsoRx, target.torsoRx);
  p.torsoRy = d(p.torsoRy, target.torsoRy);
  p.torsoRz = d(p.torsoRz, target.torsoRz);
  p.headRx = d(p.headRx, target.headRx);
  p.headRy = d(p.headRy, target.headRy);
  p.headRz = d(p.headRz, target.headRz);
  p.leftLegRz = d(p.leftLegRz, target.leftLegRz);
  p.leftKneeRz = d(p.leftKneeRz, target.leftKneeRz);
  p.leftFootRz = d(p.leftFootRz, target.leftFootRz);
  p.rightLegRz = d(p.rightLegRz, target.rightLegRz);
  p.rightKneeRz = d(p.rightKneeRz, target.rightKneeRz);
  p.rightFootRz = d(p.rightFootRz, target.rightFootRz);
  p.leftArmRx = d(p.leftArmRx, target.leftArmRx);
  p.leftArmRy = d(p.leftArmRy, target.leftArmRy);
  p.leftArmRz = d(p.leftArmRz, target.leftArmRz);
  p.leftElbowRz = d(p.leftElbowRz, target.leftElbowRz);
  p.rightArmRx = d(p.rightArmRx, target.rightArmRx);
  p.rightArmRy = d(p.rightArmRy, target.rightArmRy);
  p.rightArmRz = d(p.rightArmRz, target.rightArmRz);
  p.rightElbowRz = d(p.rightElbowRz, target.rightElbowRz);
  p.weaponRz = d(p.weaponRz, target.weaponRz);
  p.holsterRz = d(p.holsterRz, target.holsterRz);

  rig.bodyPivot.position.y = p.bodyY;
  rig.bodyPivot.rotation.set(p.bodyRx, p.bodyRy, p.bodyZ);
  rig.torsoPivot.rotation.set(p.torsoRx, p.torsoRy, p.torsoRz);
  rig.headGroup.rotation.set(p.headRx, p.headRy, p.headRz);
  rig.leftLegPivot.rotation.set(0, 0, p.leftLegRz);
  rig.leftKneePivot.rotation.set(0, 0, p.leftKneeRz);
  rig.leftFootPivot.rotation.set(0, 0, p.leftFootRz);
  rig.rightLegPivot.rotation.set(0, 0, p.rightLegRz);
  rig.rightKneePivot.rotation.set(0, 0, p.rightKneeRz);
  rig.rightFootPivot.rotation.set(0, 0, p.rightFootRz);
  rig.leftArmPivot.rotation.set(p.leftArmRx, p.leftArmRy, p.leftArmRz);
  rig.leftElbowPivot.rotation.set(0, 0, p.leftElbowRz);
  rig.rightArmPivot.rotation.set(p.rightArmRx, p.rightArmRy, p.rightArmRz);
  rig.rightElbowPivot.rotation.set(0, 0, p.rightElbowRz);
  rig.weaponMount.rotation.set(0, 0, p.weaponRz);
  rig.hipHolster.rotation.set(0, 0, p.holsterRz);

  const peakEnergy = Math.max(bodyAura, transferIntensity, weaponCharge);

  // Cloak / Wings animation
  const windPush = (opts.windSpeed ?? 0) * 0.04;
  for (let i = 0; i < rig.cloakWings.length; i++) {
    const w = rig.cloakWings[i];
    const side = i % 2 === 0 ? 1 : -1;
    if (def.visual.cloakStyle === 'wings' || def.visual.cloakStyle === 'void_wings') {
      w.rotation.y = Math.sin(opts.time * (4.2 + peakEnergy * 2.5)) * (0.28 + peakEnergy * 0.12) * side;
    } else {
      w.rotation.z = -0.2 - Math.abs(windPush) - peakEnergy * 0.22 - Math.sin(opts.time * 3.8 + i) * 0.08;
    }
  }

  // Aura & Weapon Energy Channeling FX (toned-down, strictly reserved for 'aura' weapons!)
  const auraColorHex = opts.throwChargeColor ?? def.accentHex;
  _tmpAuraColor.set(auraColorHex);

  const auraMat = rig.auraRing.material as THREE.MeshBasicMaterial;
  auraMat.opacity = opts.isKiller
    ? 0.48
    : 0.12 + Math.sin(opts.time * 3.2) * 0.04 + bodyAura * 0.34;
  rig.auraRing.scale.setScalar(1 + bodyAura * 0.42);
  rig.auraRing.rotation.z = opts.time * (0.4 + peakEnergy * 1.8);

  if (bodyAura > 0.03) {
    rig.channelVortex.visible = true;
    const pulse = 0.92 + Math.sin(opts.time * 18) * 0.1;
    (rig.channelInnerRing.material as THREE.MeshBasicMaterial).color.copy(_tmpAuraColor);
    (rig.channelInnerRing.material as THREE.MeshBasicMaterial).opacity = bodyAura * 0.46;
    rig.channelInnerRing.rotation.z = opts.time * 3.8;
    rig.channelInnerRing.scale.setScalar((0.72 + bodyAura * 0.45) * pulse);

    (rig.channelOuterRing.material as THREE.MeshBasicMaterial).color.copy(_tmpAuraColor);
    (rig.channelOuterRing.material as THREE.MeshBasicMaterial).opacity = bodyAura * 0.32;
    rig.channelOuterRing.rotation.z = -opts.time * 2.6;
    rig.channelOuterRing.scale.setScalar(0.78 + bodyAura * 0.55);

    const climb = windup > 0 ? smoothstep01(0.05, 0.82, windup) : bodyAura * 0.45;
    (rig.channelSpiralRingA.material as THREE.MeshBasicMaterial).color.copy(_tmpAuraColor);
    (rig.channelSpiralRingA.material as THREE.MeshBasicMaterial).opacity = bodyAura * 0.44;
    rig.channelSpiralRingA.position.y = 0.52 + climb * 1.32;
    rig.channelSpiralRingA.rotation.y = opts.time * 6.4;
    rig.channelSpiralRingA.scale.setScalar(Math.max(0.42, 1.25 - climb * 0.78));

    (rig.channelSpiralRingB.material as THREE.MeshBasicMaterial).opacity = bodyAura * 0.38;
    rig.channelSpiralRingB.position.y = 0.88 + climb * 0.96;
    rig.channelSpiralRingB.rotation.y = -opts.time * 7.6;
    rig.channelSpiralRingB.scale.setScalar(Math.max(0.45, 1.18 - climb * 0.68));
  } else {
    rig.channelVortex.visible = false;
  }

  // Body-to-Weapon Conduit (Chest -> Shoulder -> Hand) active strictly for Aura/Orb weapons
  if (transferIntensity > 0.02) {
    rig.bodyPivot.updateWorldMatrix(true, true);
    rig.weaponMount.getWorldPosition(_tmpHand);
    rig.bodyPivot.worldToLocal(_tmpHand);
    rig.rightArmPivot.getWorldPosition(_tmpShoulder);
    rig.bodyPivot.worldToLocal(_tmpShoulder);
    const bulk = def.visual.bulk;
    _tmpChest.set(0.14 * bulk, 0.42, 0);
    rig.torsoPivot.localToWorld(_tmpChest);
    rig.bodyPivot.worldToLocal(_tmpChest);
    updateAuraTransferEffect(rig.auraTransfer, {
      origin: _tmpChest,
      shoulder: _tmpShoulder,
      target: _tmpHand,
      time: opts.time,
      transferIntensity: transferIntensity * 0.75,
      colorHex: auraColorHex,
    });
  } else {
    rig.auraTransfer.group.visible = false;
  }

  // Weapon Energy Core Surge (for Aura weapons only — physical spears/knives/axes stay clean)
  if (weaponCharge > 0.03) {
    rig.weaponAuraGroup.visible = true;
    const wScale = 0.28 + weaponCharge * 0.78;
    rig.weaponAuraGroup.scale.setScalar(wScale);
    const clampedCharge = Math.min(0.95, weaponCharge);
    (rig.weaponChargeOrb.material as THREE.MeshBasicMaterial).color.copy(_tmpAuraColor);
    (rig.weaponChargeOrb.material as THREE.MeshBasicMaterial).opacity =
      Math.min(0.62, clampedCharge * (0.42 + Math.sin(opts.time * 24) * 0.1));
    rig.weaponChargeHalo.rotation.x = opts.time * 9.5;
    rig.weaponChargeHalo.rotation.z = opts.time * 5.2;
    (rig.weaponChargeHalo.material as THREE.MeshBasicMaterial).opacity = Math.min(0.65, clampedCharge * 0.58);
    (rig.weaponChargeFlare.material as THREE.MeshBasicMaterial).color.copy(_tmpAuraColor);
    (rig.weaponChargeFlare.material as THREE.MeshBasicMaterial).opacity = Math.min(0.55, clampedCharge * 0.42);
  } else {
    rig.weaponAuraGroup.visible = false;
  }

  for (let i = 0; i < rig.emissiveMaterials.length; i++) {
    const m = rig.emissiveMaterials[i];
    if (opts.hitFlash > 0.02) {
      m.emissive.setHex(0xffffff);
      m.emissiveIntensity = 0.9 + opts.hitFlash * 1.4;
    } else if (peakEnergy > 0.12) {
      m.emissive.copy(rig.baseEmissiveColors[i]).lerp(_tmpAuraColor, Math.min(1, peakEnergy * 0.5));
      m.emissiveIntensity = 0.55 + peakEnergy * 0.75;
    } else {
      m.emissive.copy(rig.baseEmissiveColors[i]);
      m.emissiveIntensity = opts.isKiller ? 0.95 : 0.52;
    }
  }
}

export interface Dragon3DRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  neckPivot: THREE.Group;
  headGroup: THREE.Group;
  jaw: THREE.Group;
  wingLeftInner: THREE.Group;
  wingLeftOuter: THREE.Group;
  wingRightInner: THREE.Group;
  wingRightOuter: THREE.Group;
  tailJoints: THREE.Group[];
  breathCone: THREE.Group;
  mistShellMesh: THREE.Mesh;
  mistShellMat: THREE.ShaderMaterial;
  mistSprites: { sprite: THREE.Sprite; phase: number; spread: number; isCore: boolean }[];
}

/**
 * Helper to create a swept, continuous-surface custom triangulated wing membrane
 * spanning across explicit anatomical arm/finger vertices (zero degenerate slabs).
 */
function makeTriangulatedMembrane(
  tris: [THREE.Vector3, THREE.Vector3, THREE.Vector3][],
  mat: THREE.Material
): THREE.Mesh {
  const positions = new Float32Array(tris.length * 9);
  for (let i = 0; i < tris.length; i++) {
    const [a, b, c] = tris[i];
    const o = i * 9;
    positions[o] = a.x;
    positions[o + 1] = a.y;
    positions[o + 2] = a.z;
    positions[o + 3] = b.x;
    positions[o + 4] = b.y;
    positions[o + 5] = b.z;
    positions[o + 6] = c.x;
    positions[o + 7] = c.y;
    positions[o + 8] = c.z;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

function makeBoneTube(
  points: THREE.Vector3[],
  rStart: number,
  rEnd: number,
  mat: THREE.Material,
  tubularSegs = 8
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, tubularSegs, rStart, 7, false);
  const pos = geo.attributes.position;
  const ringVerts = 8;
  const numRings = Math.floor(pos.count / ringVerts);
  for (let r = 0; r < numRings; r++) {
    const t = r / Math.max(1, numRings - 1);
    const center = curve.getPointAt(t);
    const scale = THREE.MathUtils.lerp(1, rEnd / Math.max(0.001, rStart), t);
    for (let v = 0; v < ringVerts; v++) {
      const idx = r * ringVerts + v;
      pos.setXYZ(
        idx,
        center.x + (pos.getX(idx) - center.x) * scale,
        center.y + (pos.getY(idx) - center.y) * scale,
        center.z + (pos.getZ(idx) - center.z) * scale
      );
    }
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

/**
 * Builds a realistic anatomical 3D High Dragon Wyrm with procedural reptilian scale PBR textures,
 * angular sculpted predator skull, vertical-slit amber eyes, multi-tine horns & fangs,
 * muscular limbs & talons, 2-joint articulated bat wings spanning +-Z, and hierarchical undulating tail.
 */
export function buildDragon3D(): Dragon3DRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const { map: scaleMap, bumpMap: scaleBump } = getDragonScaleTextures();
  const scaleMat = new THREE.MeshStandardMaterial({
    map: scaleMap,
    bumpMap: scaleBump,
    bumpScale: 0.14,
    color: '#991b1b',
    metalness: 0.24,
    roughness: 0.44,
  });
  const darkScaleMat = new THREE.MeshStandardMaterial({
    map: scaleMap,
    bumpMap: scaleBump,
    bumpScale: 0.12,
    color: '#450a0a',
    metalness: 0.34,
    roughness: 0.48,
  });
  const bellyMat = makeStdMat('#b45309', { metalness: 0.26, roughness: 0.56 });
  const hornMat = makeStdMat('#18181b', { metalness: 0.65, roughness: 0.26 });
  const fangMat = makeStdMat('#f8fafc', { metalness: 0.08, roughness: 0.22 });
  const eyeGlowMat = makeStdMat('#fbbf24', { emissive: '#f59e0b', emissiveIntensity: 3.0 });
  const irisMat = makeStdMat('#09090b', { roughness: 0.2, metalness: 0.1 });
  const mawGlowMat = new THREE.MeshBasicMaterial({ color: '#ea580c' });
  const membraneMat = makeStdMat('#7f1d1d', {
    metalness: 0.08,
    roughness: 0.52,
    emissive: '#9a3412',
    emissiveIntensity: 0.28,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
  });

  // 1. Sculpted Muscled Torso & Keeled Breastplate (Pelvis -1.35 -> Ribcage +0.65)
  const torsoCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.35, -0.06, 0),
    new THREE.Vector3(-0.75, 0.02, 0),
    new THREE.Vector3(-0.08, 0.14, 0),
    new THREE.Vector3(0.45, 0.26, 0),
    new THREE.Vector3(0.76, 0.34, 0),
  ]);
  const torsoGeo = new THREE.TubeGeometry(torsoCurve, 18, 0.44, 14, false);
  const tPos = torsoGeo.attributes.position;
  const tRingVerts = 15;
  const tRings = Math.floor(tPos.count / tRingVerts);
  for (let r = 0; r < tRings; r++) {
    const t = r / Math.max(1, tRings - 1);
    const c = torsoCurve.getPointAt(t);
    // Slender feline-reptilian waist, deep broad chest ribcage, tapered collar
    const girth =
      t < 0.35
        ? 0.42 + (t / 0.35) * 0.24
        : t < 0.72
          ? 0.66 + Math.sin(((t - 0.35) / 0.37) * (Math.PI * 0.65)) * 0.52
          : 1.12 - ((t - 0.72) / 0.28) * 0.42;
    for (let v = 0; v < tRingVerts; v++) {
      const idx = r * tRingVerts + v;
      const dx = tPos.getX(idx) - c.x;
      const dy = tPos.getY(idx) - c.y;
      const dz = tPos.getZ(idx) - c.z;
      tPos.setXYZ(idx, c.x + dx * girth, c.y + dy * girth * 1.12, c.z + dz * girth * 0.86);
    }
  }
  torsoGeo.computeVertexNormals();
  bodyGroup.add(new THREE.Mesh(torsoGeo, scaleMat));

  // Ventral Belly Scutes & Keeled Chest Crest
  for (let i = 0; i < 7; i++) {
    const t = 0.18 + i * 0.11;
    const pt = torsoCurve.getPointAt(t);
    const w = i > 3 ? 0.34 : 0.24;
    const scute = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.85, w, 0.22, 8), bellyMat);
    scute.rotation.z = Math.PI / 2 - 0.16;
    scute.scale.set(0.55, 1.15, 0.92);
    scute.position.set(pt.x, pt.y - (i > 2 ? 0.34 : 0.22), 0);
    bodyGroup.add(scute);
  }

  // Torso Dorsal Osteoderm Spikes
  for (let i = 0; i < 6; i++) {
    const t = 0.1 + i * 0.15;
    const pt = torsoCurve.getPointAt(t);
    const spine = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.32 + (i === 3 ? 0.08 : 0), 4), hornMat);
    spine.scale.set(1.4, 1, 0.55);
    spine.position.set(pt.x - 0.06, pt.y + (i >= 2 && i <= 4 ? 0.48 : 0.34), 0);
    spine.rotation.z = 0.52;
    bodyGroup.add(spine);
  }

  // Muscular Hind Legs + Reverse Ankle + 3 Spread Talons & Compact Raptor Forearms
  for (const side of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(-0.92, -0.05, side * 0.34);
    const thigh = makeBoneTube(
      [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.05, -0.26, side * 0.08), new THREE.Vector3(-0.22, -0.48, side * 0.1)],
      0.2,
      0.11,
      darkScaleMat
    );
    const shin = makeBoneTube(
      [new THREE.Vector3(-0.22, -0.48, side * 0.1), new THREE.Vector3(-0.46, -0.68, side * 0.06)],
      0.11,
      0.065,
      scaleMat
    );
    hip.add(thigh, shin);
    for (let c = -1; c <= 1; c++) {
      const talon = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.22, 5), hornMat);
      talon.position.set(-0.48, -0.74, side * 0.06 + c * 0.055);
      talon.rotation.set(c * 0.2, 0, 1.15);
      hip.add(talon);
    }
    bodyGroup.add(hip);

    // Compact Muscular Raptor Fore-Arm tucked under Chest
    const shoulderF = new THREE.Group();
    shoulderF.position.set(0.32, 0.02, side * 0.34);
    const foreArm = makeBoneTube(
      [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.08, -0.26, side * 0.06), new THREE.Vector3(0.28, -0.34, side * 0.02)],
      0.11,
      0.058,
      darkScaleMat
    );
    shoulderF.add(foreArm);
    for (let c = -1; c <= 1; c++) {
      const fClaw = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.14, 5), hornMat);
      fClaw.position.set(0.35, -0.36, side * 0.02 + c * 0.035);
      fClaw.rotation.z = -1.25;
      shoulderF.add(fClaw);
    }
    bodyGroup.add(shoulderF);
  }

  // 2. Articulated S-Curved Wyrm Neck + Sculpted Angular Reptilian Dragon Skull
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0.68, 0.34, 0);
  bodyGroup.add(neckPivot);

  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.36, 0.26, 0),
    new THREE.Vector3(0.68, 0.56, 0),
    new THREE.Vector3(0.95, 0.72, 0),
  ]);
  const neckGeo = new THREE.TubeGeometry(neckCurve, 14, 0.28, 12, false);
  const nPos = neckGeo.attributes.position;
  const nRingVerts = 13;
  const nRings = Math.floor(nPos.count / nRingVerts);
  for (let r = 0; r < nRings; r++) {
    const t = r / Math.max(1, nRings - 1);
    const c = neckCurve.getPointAt(t);
    const scale = THREE.MathUtils.lerp(1.02, 0.64, t);
    for (let v = 0; v < nRingVerts; v++) {
      const idx = r * nRingVerts + v;
      nPos.setXYZ(
        idx,
        c.x + (nPos.getX(idx) - c.x) * scale,
        c.y + (nPos.getY(idx) - c.y) * scale * 1.05,
        c.z + (nPos.getZ(idx) - c.z) * scale * 0.85
      );
    }
  }
  neckGeo.computeVertexNormals();
  neckPivot.add(new THREE.Mesh(neckGeo, scaleMat));

  // Neck Belly Scutes + Neck Dorsal Crest Spines
  for (let i = 0; i < 4; i++) {
    const t = 0.16 + i * 0.22;
    const pt = neckCurve.getPointAt(t);
    const sc = new THREE.Mesh(new THREE.CylinderGeometry(0.16 - i * 0.015, 0.18 - i * 0.015, 0.16, 8), bellyMat);
    sc.rotation.z = -0.35;
    sc.position.set(pt.x + 0.06, pt.y - 0.16, 0);
    neckPivot.add(sc);

    const nSpike = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.26, 4), hornMat);
    nSpike.scale.set(1.3, 1, 0.55);
    nSpike.position.set(pt.x - 0.1, pt.y + 0.22, 0);
    nSpike.rotation.z = 0.62;
    neckPivot.add(nSpike);
  }

  // Sculpted Predator Dragon Head
  const headGroup = new THREE.Group();
  headGroup.position.set(0.95, 0.72, 0);
  neckPivot.add(headGroup);

  // Angular Extruded Upper Skull & Snout Profile (side silhouette)
  const upperSkullShape = new THREE.Shape();
  upperSkullShape.moveTo(-0.24, -0.06);
  upperSkullShape.lineTo(0.18, -0.04);
  upperSkullShape.lineTo(0.68, -0.02);
  upperSkullShape.lineTo(0.84, 0.04);
  upperSkullShape.lineTo(0.76, 0.16);
  upperSkullShape.lineTo(0.56, 0.19);
  upperSkullShape.lineTo(0.28, 0.24);
  upperSkullShape.lineTo(0.02, 0.28);
  upperSkullShape.lineTo(-0.22, 0.22);
  upperSkullShape.closePath();

  const upperSkullGeo = new THREE.ExtrudeGeometry(upperSkullShape, {
    depth: 0.28,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.045,
    bevelThickness: 0.045,
  });
  upperSkullGeo.translate(0, 0, -0.14);
  // Taper snout vertices forward along +X for wedge predator muzzle
  const usPos = upperSkullGeo.attributes.position;
  for (let i = 0; i < usPos.count; i++) {
    const px = usPos.getX(i);
    if (px > 0.12) {
      const taper = THREE.MathUtils.clamp(1 - (px - 0.12) / 0.92, 0.42, 1);
      usPos.setZ(i, usPos.getZ(i) * taper);
    }
  }
  upperSkullGeo.computeVertexNormals();
  headGroup.add(new THREE.Mesh(upperSkullGeo, scaleMat));

  // Nasal Bridge Spike + Flared Nostrils + Fiery Inner Gullet
  const nasalHorn = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.18, 5), hornMat);
  nasalHorn.position.set(0.72, 0.19, 0);
  nasalHorn.rotation.z = -0.58;
  const throatEmber = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), mawGlowMat);
  throatEmber.position.set(0.18, -0.04, 0);
  headGroup.add(nasalHorn, throatEmber);

  // Cheek Osteoderms, Spiked Brow Plates, Slit-Pupil Amber Eyes & 4 Swept Horns
  for (const side of [-1, 1]) {
    const brow = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.34, 4), darkScaleMat);
    brow.position.set(0.18, 0.22, side * 0.19);
    brow.rotation.set(side * 0.25, side * -0.15, 1.32);

    const cheekPlate = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.28, 4), hornMat);
    cheekPlate.position.set(-0.08, 0.01, side * 0.2);
    cheekPlate.rotation.set(side * 0.2, 0, 1.65);

    const eyeOrb = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), eyeGlowMat);
    eyeOrb.scale.set(1.25, 0.85, 0.72);
    eyeOrb.position.set(0.24, 0.12, side * 0.165);

    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.075, 0.055), irisMat);
    slit.position.set(0.26, 0.12, side * 0.188);

    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), mawGlowMat);
    nostril.position.set(0.73, 0.11, side * 0.072);

    // Massive swept crown horn + lower temple spike horn
    const mainHorn = makeCurvedHorn(0.068, 0.88, 0.26, side * 0.2, hornMat);
    mainHorn.position.set(-0.08, 0.24, side * 0.14);
    mainHorn.rotation.z = 0.78;

    const templeHorn = makeCurvedHorn(0.038, 0.44, 0.12, side * 0.22, hornMat);
    templeHorn.position.set(-0.14, 0.11, side * 0.17);
    templeHorn.rotation.z = 1.05;

    headGroup.add(brow, cheekPlate, eyeOrb, slit, nostril, mainHorn, templeHorn);
  }

  // Serrated Upper Fangs (Canines + Molars)
  const fangOffsets = [0.74, 0.6, 0.44, 0.3];
  for (const side of [-1, 1]) {
    fangOffsets.forEach((fx, idx) => {
      const f = new THREE.Mesh(
        new THREE.ConeGeometry(idx === 0 ? 0.026 : 0.018, idx === 0 ? 0.14 : 0.09, 5),
        fangMat
      );
      const zWidth = THREE.MathUtils.lerp(0.14, 0.075, (fx - 0.25) / 0.55);
      f.position.set(fx, -0.05, side * zWidth);
      f.rotation.x = Math.PI;
      headGroup.add(f);
    });
  }

  // Hinged Sculpted Lower Jaw with Chin Horns, Tongue & Lower Fangs
  const jaw = new THREE.Group();
  jaw.position.set(0.08, -0.06, 0);
  headGroup.add(jaw);

  const lowerJawShape = new THREE.Shape();
  lowerJawShape.moveTo(-0.08, 0.02);
  lowerJawShape.lineTo(0.68, 0.02);
  lowerJawShape.lineTo(0.74, -0.05);
  lowerJawShape.lineTo(0.56, -0.11);
  lowerJawShape.lineTo(0.12, -0.12);
  lowerJawShape.lineTo(-0.12, -0.06);
  lowerJawShape.closePath();

  const lowerJawGeo = new THREE.ExtrudeGeometry(lowerJawShape, {
    depth: 0.2,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.03,
    bevelThickness: 0.03,
  });
  lowerJawGeo.translate(0, 0, -0.1);
  const ljPos = lowerJawGeo.attributes.position;
  for (let i = 0; i < ljPos.count; i++) {
    const px = ljPos.getX(i);
    if (px > 0.1) {
      const taper = THREE.MathUtils.clamp(1 - (px - 0.1) / 0.85, 0.42, 1);
      ljPos.setZ(i, ljPos.getZ(i) * taper);
    }
  }
  lowerJawGeo.computeVertexNormals();
  jaw.add(new THREE.Mesh(lowerJawGeo, bellyMat));

  const tongue = new THREE.Mesh(
    new THREE.ConeGeometry(0.055, 0.48, 6),
    makeStdMat('#be123c', { roughness: 0.35, emissive: '#9f1239', emissiveIntensity: 0.35 })
  );
  tongue.rotation.z = -Math.PI / 2;
  tongue.scale.set(0.45, 1, 1.15);
  tongue.position.set(0.32, 0.015, 0);
  jaw.add(tongue);

  for (const side of [-1, 1]) {
    [0.64, 0.46, 0.3].forEach((fx, idx) => {
      const lf = new THREE.Mesh(
        new THREE.ConeGeometry(idx === 0 ? 0.022 : 0.015, idx === 0 ? 0.12 : 0.075, 5),
        fangMat
      );
      const zw = THREE.MathUtils.lerp(0.11, 0.055, fx / 0.7);
      lf.position.set(fx, 0.04, side * zw);
      jaw.add(lf);
    });
  }

  // Soft Volumetric Fire-Mist Breath Plume (billowing vapor & glowing embers, no hard cone edges)
  const breathCone = new THREE.Group();
  breathCone.position.set(0.68, -0.06, 0);
  breathCone.visible = false;

  const mistGeo = new THREE.CylinderGeometry(1.42, 0.14, 1.0, 28, 16, true);
  mistGeo.rotateZ(-Math.PI / 2);
  mistGeo.translate(0.5, 0, 0);

  const mistShellMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vec3 pos = position;
        float spread = smoothstep(0.06, 0.95, uv.y);
        float waveA = sin(pos.x * 5.2 - uTime * 7.8 + pos.z * 3.1);
        float waveB = cos(pos.x * 3.8 - uTime * 5.9 + pos.y * 4.2);
        pos.y += (waveA * 0.16 + waveB * 0.1) * spread;
        pos.z += (waveB * 0.16 - waveA * 0.1) * spread;
        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      float hash21(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.52;
        for (int i = 0; i < 4; i++) {
          v += a * noise2(p);
          p *= 2.07;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        float ang = vUv.x * 6.2831853;
        vec2 seamCoord = vec2(cos(ang) * 1.45 + sin(ang) * 0.65, vUv.y * 4.0 - uTime * 1.65);
        float n = fbm(seamCoord + vec2(0.0, sin(ang * 2.0 - uTime * 1.2) * 0.35));
        float nDetail = fbm(seamCoord * 1.9 - vec2(uTime * 0.7, uTime * 1.1));
        float vapor = smoothstep(0.22, 0.86, mix(n, nDetail, 0.45));

        float fresnel = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.75);
        float axial = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y));
        float alpha = axial * fresnel * (0.24 + 0.76 * vapor) * 0.56 * uIntensity;

        vec3 throatGlow = vec3(1.0, 0.82, 0.42);
        vec3 fireMist = vec3(0.95, 0.38, 0.1);
        vec3 smokeMist = vec3(0.38, 0.18, 0.14);
        vec3 col = mix(throatGlow, fireMist, smoothstep(0.04, 0.38, vUv.y));
        col = mix(col, smokeMist, smoothstep(0.45, 0.96, vUv.y));
        col += vec3(0.25, 0.12, 0.03) * vapor * (1.0 - vUv.y);

        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  });

  const mistShellMesh = new THREE.Mesh(mistGeo, mistShellMat);
  breathCone.add(mistShellMesh);

  // Layered camera-facing wispy mist puffs flowing from dragon jaws onto the target
  const mistTex = getDragonMistTexture();
  const mistSprites: { sprite: THREE.Sprite; phase: number; spread: number; isCore: boolean }[] = [];
  for (let i = 0; i < 20; i++) {
    const isCore = i % 3 === 0;
    const spMat = new THREE.SpriteMaterial({
      map: mistTex,
      color: isCore ? '#fb923c' : '#ea580c',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: isCore ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const sprite = new THREE.Sprite(spMat);
    breathCone.add(sprite);
    mistSprites.push({
      sprite,
      phase: i / 20,
      spread: ((i * 7) % 11) / 10 - 0.5,
      isCore,
    });
  }
  headGroup.add(breathCone);

  // 3. True 2-Joint Articulated Cambered Dragon Wings (Left +Z, Right -Z)
  // Rotation around X lifts & beats symmetrically UP/DOWN with natural outer-wing whip!
  const buildArticulatedDragonWing = (side: 1 | -1) => {
    const innerPivot = new THREE.Group();
    innerPivot.position.set(0.32, 0.36, side * 0.3);

    // Shoulder -> Elbow -> Wrist anatomical wing arm
    const pShoulder = new THREE.Vector3(0, 0, 0);
    const pElbow = new THREE.Vector3(-0.18, 0.24, side * 0.95);
    const pWrist = new THREE.Vector3(0.28, 0.42, side * 1.92);
    const pFlankRoot = new THREE.Vector3(-1.18, -0.3, side * 0.14);
    const pFlankMid = new THREE.Vector3(-1.35, -0.08, side * 0.88);

    const upperArm = makeBoneTube([pShoulder, pElbow], 0.11, 0.082, darkScaleMat, 7);
    const forearm = makeBoneTube([pElbow, pWrist], 0.084, 0.068, darkScaleMat, 8);
    const thumbClaw = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.22, 5), hornMat);
    thumbClaw.position.set(pWrist.x + 0.14, pWrist.y + 0.08, pWrist.z + side * 0.04);
    thumbClaw.rotation.z = -0.8;

    const innerMembrane = makeTriangulatedMembrane(
      [
        [pShoulder, pElbow, pFlankRoot],
        [pElbow, pFlankMid, pFlankRoot],
        [pElbow, pWrist, pFlankMid],
      ],
      membraneMat
    );

    // Outer Hand/Finger Pivot mounted cleanly at the Wing Wrist
    const outerPivot = new THREE.Group();
    outerPivot.position.copy(pWrist);

    // Local coordinates from Wrist
    const oZero = new THREE.Vector3(0, 0, 0);
    const f1Tip = new THREE.Vector3(-0.34, 0.18, side * 2.28); // Main leading wingtip
    const f2Tip = new THREE.Vector3(-1.22, -0.18, side * 1.88);
    const f3Tip = new THREE.Vector3(-1.62, -0.38, side * 1.12);
    const f4Tip = new THREE.Vector3(-1.72, -0.42, side * 0.38);
    const oFlankJoin = new THREE.Vector3(-1.63, -0.5, side * -1.04); // connects cleanly to inner flank mid

    const spar1 = makeBoneTube([oZero, new THREE.Vector3(-0.12, 0.22, side * 1.15), f1Tip], 0.056, 0.018, hornMat, 8);
    const spar2 = makeBoneTube([oZero, new THREE.Vector3(-0.55, 0.04, side * 0.96), f2Tip], 0.038, 0.012, hornMat, 7);
    const spar3 = makeBoneTube([oZero, new THREE.Vector3(-0.78, -0.08, side * 0.56), f3Tip], 0.032, 0.011, hornMat, 7);
    const spar4 = makeBoneTube([oZero, new THREE.Vector3(-0.82, -0.14, side * 0.18), f4Tip], 0.028, 0.01, hornMat, 6);

    const outerMembrane = makeTriangulatedMembrane(
      [
        [oZero, f1Tip, f2Tip],
        [oZero, f2Tip, f3Tip],
        [oZero, f3Tip, f4Tip],
        [oZero, f4Tip, oFlankJoin],
      ],
      membraneMat
    );

    outerPivot.add(spar1, spar2, spar3, spar4, outerMembrane);
    innerPivot.add(upperArm, forearm, thumbClaw, innerMembrane, outerPivot);
    bodyGroup.add(innerPivot);
    return { innerPivot, outerPivot };
  };

  const leftWing = buildArticulatedDragonWing(1);
  const rightWing = buildArticulatedDragonWing(-1);

  // 4. Hierarchical Skeletal Tail Chain (10 continuous overlapping articulated segments + barbed tail blade)
  const tailJoints: THREE.Group[] = [];
  let parentTail: THREE.Object3D = bodyGroup;
  for (let i = 0; i < 10; i++) {
    const t = i / 9;
    const joint = new THREE.Group();
    joint.position.set(i === 0 ? -1.32 : -0.34, i === 0 ? -0.05 : 0, 0);

    const rFront = THREE.MathUtils.lerp(0.24, 0.055, t);
    const rBack = THREE.MathUtils.lerp(0.2, 0.038, t);
    const segLen = 0.37;

    const segGeo = new THREE.CylinderGeometry(rBack, rFront, segLen, 9);
    segGeo.rotateZ(Math.PI / 2);
    segGeo.translate(-segLen * 0.45, 0, 0);
    const segMesh = new THREE.Mesh(segGeo, i % 2 === 0 ? scaleMat : darkScaleMat);
    joint.add(segMesh);

    if (i < 9) {
      const tSpike = new THREE.Mesh(new THREE.ConeGeometry(0.035 * (1 - t * 0.5), 0.18 * (1 - t * 0.35), 4), hornMat);
      tSpike.scale.set(1.3, 1, 0.5);
      tSpike.position.set(-0.18, rFront + 0.04, 0);
      tSpike.rotation.z = 0.6;
      joint.add(tSpike);
    } else {
      // Barbed obsidian spear-spade tail tip
      const spade = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.58, 4), hornMat);
      spade.rotation.z = Math.PI / 2;
      spade.scale.set(0.22, 1, 1.35);
      spade.position.x = -0.45;
      const barbL = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.28, 4), darkScaleMat);
      barbL.rotation.set(0.35, 0, 1.9);
      barbL.position.set(-0.26, 0, 0.12);
      const barbR = barbL.clone();
      barbR.rotation.x = -0.35;
      barbR.position.z = -0.12;
      joint.add(spade, barbL, barbR);
    }

    parentTail.add(joint);
    tailJoints.push(joint);
    parentTail = joint;
  }

  enableShadows(root, true, false);
  return {
    root,
    bodyGroup,
    neckPivot,
    headGroup,
    jaw,
    wingLeftInner: leftWing.innerPivot,
    wingLeftOuter: leftWing.outerPivot,
    wingRightInner: rightWing.innerPivot,
    wingRightOuter: rightWing.outerPivot,
    tailJoints,
    breathCone,
    mistShellMesh,
    mistShellMat,
    mistSprites,
  };
}

export function animateDragon3D(
  dragon: Dragon3DRig,
  time: number,
  breatheFire: boolean | number = false,
  breathTargetWorld?: THREE.Vector3
): void {
  const intensity =
    typeof breatheFire === 'number'
      ? THREE.MathUtils.clamp(breatheFire, 0, 1)
      : breatheFire
        ? 1
        : 0;

  const wingPhase = time * 5.2;
  const flapInner = Math.sin(wingPhase) * 0.52 + 0.08;
  const flapOuter = Math.sin(wingPhase - 0.65) * 0.44 - 0.12;

  // Lift & beat symmetrically UP/DOWN around X axis (+Z left / -Z right)
  dragon.wingLeftInner.rotation.x = -flapInner;
  dragon.wingRightInner.rotation.x = flapInner;
  dragon.wingLeftOuter.rotation.x = -flapOuter;
  dragon.wingRightOuter.rotation.x = flapOuter;

  // Natural aerodynamic flight counter-heave & chest pitch opposing downstroke
  dragon.bodyGroup.position.y = -Math.sin(wingPhase) * 0.16;
  dragon.bodyGroup.rotation.z = Math.cos(wingPhase) * 0.055;

  // Expressive S-curved neck weave & predatory head lunge on fire breath
  dragon.neckPivot.rotation.z = Math.sin(time * 2.1) * 0.08 - intensity * 0.14;
  dragon.neckPivot.rotation.y = Math.sin(time * 1.4) * 0.07;
  dragon.headGroup.rotation.z = -dragon.neckPivot.rotation.z * 0.55 + intensity * 0.1;

  dragon.jaw.rotation.z = THREE.MathUtils.lerp(
    -0.05 + Math.sin(time * 2.8) * 0.045,
    -0.54,
    intensity
  );

  if (intensity > 0.01) {
    dragon.breathCone.visible = true;
    let reach = 4.6;
    if (breathTargetWorld) {
      dragon.headGroup.updateWorldMatrix(true, false);
      _tmpDragonTarget.copy(breathTargetWorld);
      dragon.headGroup.worldToLocal(_tmpDragonTarget);
      _tmpDragonDir.copy(_tmpDragonTarget).sub(dragon.breathCone.position);
      const dist = _tmpDragonDir.length();
      if (dist > 0.25) {
        reach = THREE.MathUtils.clamp(dist * 1.04, 2.0, 9.0);
        dragon.breathCone.quaternion.setFromUnitVectors(_xAxis, _tmpDragonDir.normalize());
      }
    } else {
      dragon.breathCone.quaternion.identity();
    }

    const pulseY = 0.88 + Math.sin(time * 9.5) * 0.09;
    const pulseZ = 0.88 + Math.cos(time * 7.2) * 0.09;
    dragon.mistShellMesh.scale.set(reach, pulseY, pulseZ);
    dragon.mistShellMat.uniforms.uTime.value = time;
    dragon.mistShellMat.uniforms.uIntensity.value = intensity;

    for (let i = 0; i < dragon.mistSprites.length; i++) {
      const m = dragon.mistSprites[i];
      const t = (time * (m.isCore ? 0.72 : 0.52) + m.phase) % 1;
      const swirl = time * 3.4 + m.phase * 14.0;
      const radialSpread = (0.12 + t * 1.18) * (0.45 + Math.abs(m.spread) * 0.8);
      m.sprite.position.set(
        t * reach * 1.05,
        Math.sin(swirl) * radialSpread * 0.75 + t * 0.22,
        Math.cos(swirl * 0.85) * radialSpread * 0.75
      );
      const puffSize = THREE.MathUtils.lerp(0.45, m.isCore ? 1.85 : 2.55, Math.pow(t, 0.72));
      m.sprite.scale.set(puffSize, puffSize * 0.88, 1);

      const env = smoothstep01(0.0, 0.18, t) * (1.0 - smoothstep01(0.58, 1.0, t));
      const mat = m.sprite.material as THREE.SpriteMaterial;
      mat.opacity = env * (m.isCore ? 0.28 : 0.42) * intensity;
      if (m.isCore) {
        _tmpMistTint.set('#fde68a').lerp(_tmpAuraColor.set('#f97316'), smoothstep01(0.1, 0.75, t));
      } else {
        _tmpMistTint.set('#fb923c').lerp(_tmpAuraColor.set('#6b3a2e'), smoothstep01(0.25, 0.92, t));
      }
      mat.color.copy(_tmpMistTint);
      mat.rotation = swirl * 0.25;
    }
  } else {
    dragon.breathCone.visible = false;
  }

  // Smooth multi-axis S-wave propagating continuously down skeletal tail chain
  for (let i = 0; i < dragon.tailJoints.length; i++) {
    const amp = 0.075 + i * 0.008;
    dragon.tailJoints[i].rotation.z = Math.sin(time * 4.4 - i * 0.52) * amp;
    dragon.tailJoints[i].rotation.y = Math.cos(time * 2.9 - i * 0.48) * (amp * 0.72);
  }
}

export interface Ragdoll3DGroup {
  limbs: THREE.Mesh[];
}

export function buildRagdoll3DParts(charId: CharacterId): THREE.Mesh[] {
  const v = CHARACTERS[charId].visual;
  const pMat = makeStdMat(v.primary, { metalness: 0.45, roughness: 0.42 });
  const aMat = makeStdMat(v.accent, { emissive: v.accent, emissiveIntensity: 1.1 });
  const tMat = makeStdMat(v.trim, { metalness: 0.8, roughness: 0.25 });

  const meshes = [
    new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.44, 6, 10), pMat),
    new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), aMat),
    new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.34, 4, 8), tMat),
    new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.34, 4, 8), tMat),
    new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.42, 4, 8), pMat),
    new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.42, 4, 8), pMat),
  ];
  meshes.forEach((m) => {
    m.castShadow = true;
  });
  return meshes;
}
