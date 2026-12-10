import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { gameAudio } from '../game/audio';
import { CHARACTERS } from '../game/catalog';
import { FourDTesseractField } from '../game/fourDEffects';
import {
  animateDragon3D,
  animateFighter3DRig,
  buildDragon3D,
  buildFighter3DRig,
  Fighter3DRig,
  setFighterWeapon3D,
} from '../game/threeModels';
import { createLavaSurface } from '../game/fx/lava.js';
import {
  afterSoftwareDraw,
  computeUltraHdDpr,
  createJaggedMountainRidge,
  createStudioRenderer,
  createVolcanicSkyDome,
  disposeObjectHierarchy,
  getBasaltTextures,
  getContactShadowTexture,
  getParticleGlowTexture,
  getRuneRingTexture,
} from '../game/threeShared';
import { getStageDimensions, getStagePointerCoords } from '../game/viewport';
import { CharacterId, WeaponId } from '../game/types';

interface LobbyStageCanvasProps {
  characterId: CharacterId;
  weaponId: WeaponId;
}

const EMBER_COUNT = 72;
const _dummy = new THREE.Object3D();

export function LobbyStageCanvas({ characterId, weaponId }: LobbyStageCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const charRef = useRef<CharacterId>(characterId);
  const weaponRef = useRef<WeaponId>(weaponId);
  const flourishRef = useRef(0);
  const syncRigRef = useRef<((charId: CharacterId, weaponId: WeaponId) => void) | null>(null);

  useEffect(() => {
    charRef.current = characterId;
    weaponRef.current = weaponId;
    syncRigRef.current?.(characterId, weaponId);
  }, [characterId, weaponId]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let bundle: ReturnType<typeof createStudioRenderer>;
    try {
      bundle = createStudioRenderer(mount, { exposure: 1.06, shadows: true });
    } catch {
      return;
    }

    const { renderer, isSoftwareGl, envTexture } = bundle;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#090b12');
    scene.fog = new THREE.FogExp2('#0e111b', 0.022);
    scene.environment = envTexture;

    const initW = Math.max(1, mount.clientWidth || window.innerWidth);
    const initH = Math.max(1, mount.clientHeight || window.innerHeight);
    const camera = new THREE.PerspectiveCamera(42, initW / initH, 0.1, 140);

    // Optional GPU-only MSAA Bloom Postprocessing (subtle high-threshold bloom)
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      const dpr = computeUltraHdDpr(initW, initH, false);
      const rt = new THREE.WebGLRenderTarget(
        Math.max(1, Math.floor(initW * dpr)),
        Math.max(1, Math.floor(initH * dpr)),
        {
          type: THREE.HalfFloatType,
          samples: renderer.capabilities.isWebGL2 ? 4 : 0,
        }
      );
      composer = new EffectComposer(renderer, rt);
      composer.setPixelRatio(dpr);
      composer.setSize(initW, initH);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.floor(initW * 0.5)), Math.max(1, Math.floor(initH * 0.5))),
        0.16,
        0.28,
        0.92
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    }

    // Lighting: Balanced Warm Dragon Spire Key + Subtle Rim + Natural Hero Fill
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x3b1810, 0.72);
    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.05);
    keyLight.position.set(5.5, 9.2, 6.4);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 26;
      const d = 6;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
    }

    const rimLight = new THREE.PointLight(0xf97316, 2.8, 20);
    rimLight.position.set(-3.2, 2.8, -3.5);
    const heroAccentLight = new THREE.PointLight(CHARACTERS[charRef.current].accentHex, 1.1, 10);
    heroAccentLight.position.set(1.6, 2.4, 2.2);

    scene.add(hemi, keyLight, rimLight, heroAccentLight);

    // Basalt Dragon Spire Citadel Dais
    const { map: basaltMap, bumpMap: basaltBump } = getBasaltTextures(
      isSoftwareGl ? 1 : renderer.capabilities.getMaxAnisotropy()
    );
    const stoneMat = new THREE.MeshStandardMaterial({
      map: basaltMap,
      bumpMap: basaltBump,
      bumpScale: 0.08,
      roughness: 0.84,
      metalness: 0.14,
    });

    const stageGroup = new THREE.Group();
    const upperDais = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.65, 0.44, 32), stoneMat);
    upperDais.position.y = -0.22;
    upperDais.receiveShadow = true;

    const lowerDais = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.9, 0.56, 32), stoneMat);
    lowerDais.position.y = -0.72;
    lowerDais.receiveShadow = true;

    const citadelFloor = new THREE.Mesh(new THREE.CylinderGeometry(18, 20, 0.6, 48), stoneMat);
    citadelFloor.position.y = -1.25;
    citadelFloor.receiveShadow = true;
    stageGroup.add(upperDais, lowerDais, citadelFloor);

    // Subtle Arcane Rune Ring engraved on Dais
    const runeMat = new THREE.MeshBasicMaterial({
      map: getRuneRingTexture(isSoftwareGl ? 1 : 4),
      color: new THREE.Color(CHARACTERS[charRef.current].accentHex),
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const runeDisc = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 4.5), runeMat);
    runeDisc.rotation.x = -Math.PI / 2;
    runeDisc.position.y = 0.012;
    stageGroup.add(runeDisc);

    // Hero contact shadow under boots
    const contactMat = new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), contactMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.015;
    stageGroup.add(contactShadow);

    // Four Obsidian Citadel Pillars with Flame Braziers
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const px = Math.cos(ang) * 4.55;
      const pz = Math.sin(ang) * 4.55;
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 3.2, 8), stoneMat);
      pillar.position.set(px, 0.6, pz);
      pillar.castShadow = !isSoftwareGl;
      pillar.receiveShadow = true;

      const bowl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.22, 0.24, 8),
        new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.75, roughness: 0.35 })
      );
      bowl.position.set(px, 2.28, pz);

      const flameOrb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.22, 1),
        new THREE.MeshBasicMaterial({ color: '#fb923c' })
      );
      flameOrb.position.set(px, 2.52, pz);
      stageGroup.add(pillar, bowl, flameOrb);
    }

    // Sky Dome + Volcanic Caldera Basin Glow Ring + Jagged Mountain Ridges
    scene.add(createVolcanicSkyDome(95));

    const lavaSegs = isSoftwareGl ? 28 : 48;
    const lavaSurface = createLavaSurface({
      width: 96,
      depth: 96,
      segsX: lavaSegs,
      segsY: lavaSegs,
    });
    lavaSurface.mesh.position.set(0, -2.1, -4);
    stageGroup.add(lavaSurface.mesh);

    // Jagged displaced volcanic ridge ring circling the spire
    const backRidge = createJaggedMountainRidge({
      width: 68,
      depth: 18,
      maxHeight: 14.5,
      segX: 60,
      segZ: 12,
      seed: 2.4,
    });
    backRidge.position.set(0, -2.6, -24);
    stageGroup.add(backRidge);

    const leftRidge = createJaggedMountainRidge({
      width: 56,
      depth: 16,
      maxHeight: 12,
      segX: 48,
      segZ: 10,
      seed: 5.1,
    });
    leftRidge.rotation.y = Math.PI * 0.45;
    leftRidge.position.set(-25, -2.6, -6);
    stageGroup.add(leftRidge);

    const rightRidge = createJaggedMountainRidge({
      width: 56,
      depth: 16,
      maxHeight: 12.5,
      segX: 48,
      segZ: 10,
      seed: 8.3,
    });
    rightRidge.rotation.y = -Math.PI * 0.45;
    rightRidge.position.set(25, -2.6, -6);
    stageGroup.add(rightRidge);

    // Natural staggered basalt cliff boulders around the citadel rim
    const rockGeo = new THREE.DodecahedronGeometry(1.1, 0);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.2;
      const dist = 6.8 + (i % 3) * 2.4;
      const rock = new THREE.Mesh(rockGeo, stoneMat);
      rock.position.set(Math.cos(a) * dist, -0.9 + (i % 2) * 0.25, Math.sin(a) * dist);
      rock.scale.set(1.2 + (i % 3) * 0.45, 0.7 + (i % 4) * 0.35, 1.1 + ((i + 1) % 3) * 0.4);
      rock.rotation.set(i * 0.4, i * 1.1, i * 0.25);
      rock.receiveShadow = true;
      stageGroup.add(rock);
    }

    scene.add(stageGroup);

    // Subtle 4D Chrono-Astrolabe Halo behind Champion
    const activeChar = CHARACTERS[charRef.current];
    const tesseract = new FourDTesseractField({
      radius: 2.0,
      primaryHex: activeChar.accentHex,
      secondaryHex: activeChar.secondaryHex,
      showRings: true,
    });
    tesseract.group.position.set(0, 1.6, -2.1);
    tesseract.setOpacity(0.24);
    scene.add(tesseract.group);

    // Articulated 3D High Dragon Patrolling Overhead
    const dragon = buildDragon3D();
    dragon.root.scale.setScalar(0.75);
    scene.add(dragon.root);

    // Rising Volumetric Embers (Single InstancedMesh)
    const emberGeo = new THREE.PlaneGeometry(0.14, 0.14);
    const emberMat = new THREE.MeshBasicMaterial({
      map: getParticleGlowTexture(),
      color: '#fb923c',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const embersMesh = new THREE.InstancedMesh(emberGeo, emberMat, EMBER_COUNT);
    embersMesh.frustumCulled = false;
    const embersData = Array.from({ length: EMBER_COUNT }, () => ({
      x: (Math.random() - 0.5) * 14,
      y: Math.random() * 6,
      z: (Math.random() - 0.5) * 12,
      vy: 0.45 + Math.random() * 0.85,
      scale: 0.6 + Math.random() * 1.1,
      phase: Math.random() * Math.PI * 2,
    }));
    scene.add(embersMesh);

    // Active 3D Fighter Rig
    let heroRig: Fighter3DRig = buildFighter3DRig(charRef.current, weaponRef.current);
    heroRig.root.position.set(0, 0, 0);
    // Face three-quarter towards camera (+Z/+X)
    heroRig.root.rotation.y = -0.35;
    scene.add(heroRig.root);

    syncRigRef.current = (nextCharId, nextWeaponId) => {
      const nextDef = CHARACTERS[nextCharId];
      if (heroRig.charId !== nextCharId) {
        scene.remove(heroRig.root);
        disposeObjectHierarchy(heroRig.root);
        heroRig = buildFighter3DRig(nextCharId, nextWeaponId);
        heroRig.root.rotation.y = -0.35;
        scene.add(heroRig.root);
      } else {
        setFighterWeapon3D(heroRig, nextWeaponId);
      }
      tesseract.setColors(nextDef.accentHex, nextDef.secondaryHex);
      runeMat.color.set(nextDef.accentHex);
      heroAccentLight.color.set(nextDef.accentHex);
    };

    // Interactive 3D Orbit & Click-to-Flourish
    let orbitYaw = 0;
    let targetYaw = 0;
    let orbitPitch = 0.14;
    let targetPitch = 0.14;
    let isPointerDown = false;
    let downX = 0;
    let downY = 0;
    let totalDragPx = 0;

    const onPointerDown = (e: PointerEvent) => {
      isPointerDown = true;
      const local = getStagePointerCoords(mount, e.clientX, e.clientY);
      downX = local.x;
      downY = local.y;
      totalDragPx = 0;
    };

    const onPointerMove = (e: PointerEvent) => {
      const local = getStagePointerCoords(mount, e.clientX, e.clientY);
      const dims = getStageDimensions(mount);
      if (isPointerDown) {
        const dx = local.x - downX;
        const dy = local.y - downY;
        totalDragPx += Math.hypot(dx, dy);
        downX = local.x;
        downY = local.y;
        targetYaw = THREE.MathUtils.clamp(targetYaw - dx * 0.006, -1.35, 1.35);
        targetPitch = THREE.MathUtils.clamp(targetPitch + dy * 0.004, -0.1, 0.65);
      } else {
        const nx = (local.x / dims.width - 0.5) * 2;
        const ny = (local.y / dims.height - 0.5) * 2;
        targetYaw = THREE.MathUtils.clamp(-nx * 0.28, -0.35, 0.35);
        targetPitch = THREE.MathUtils.clamp(0.14 + ny * 0.1, 0.04, 0.32);
      }
    };

    const onPointerUp = () => {
      if (isPointerDown && totalDragPx < 8) {
        flourishRef.current = 0.65;
        gameAudio.playBladeClink();
      }
      isPointerDown = false;
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const onResize = () => {
      const { width: w, height: h } = getStageDimensions(mount);
      const dpr = computeUltraHdDpr(w, h, isSoftwareGl);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h);
      composer?.setPixelRatio(dpr);
      composer?.setSize(w, h);
      bloomPass?.setSize(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(mount);
    window.addEventListener('resize', onResize);

    let disposed = false;
    let rafId = 0;
    let timerId = 0;
    let last = performance.now();
    let elapsed = 0;
    let slowFrameStreak = 0;

    const frame = () => {
      if (disposed) return;
      const now = performance.now();
      const rawDt = (now - last) / 1000;
      const dt = Math.min(0.05, Math.max(0, rawDt));
      last = now;
      elapsed += dt;

      if (flourishRef.current > 0) {
        flourishRef.current = Math.max(0, flourishRef.current - dt);
      }

      // Smooth orbit damping
      orbitYaw = THREE.MathUtils.damp(orbitYaw, targetYaw, 6, dt);
      orbitPitch = THREE.MathUtils.damp(orbitPitch, targetPitch, 6, dt);
      const isCompact = (mount.clientHeight || window.innerHeight) < 520;
      const camRadius = isCompact ? 5.8 : 5.45;
      const lookY = isCompact ? 1.1 : 1.18;

      camera.position.set(
        Math.sin(orbitYaw) * camRadius,
        lookY + 0.55 + Math.sin(orbitPitch) * 2.2,
        Math.cos(orbitYaw) * camRadius
      );
      camera.lookAt(0, lookY, 0);

      // Update 4D Tesseract hypercube & Rune Ring
      tesseract.update(elapsed, 0.9);
      runeDisc.rotation.z = elapsed * 0.16;
      lavaSurface.update(elapsed);

      // Hero animation
      animateFighter3DRig(heroRig, {
        time: elapsed,
        facing: 1,
        aimAngleRad: 0.25,
        aimPull: 0,
        throwSwing: 0,
        hitFlash: 0,
        flourishTimer: flourishRef.current,
        windSpeed: Math.sin(elapsed * 0.9) * 1.4,
      });

      // Patrolling High Dragon in background orbit
      const dragonAngle = elapsed * 0.24;
      const dX = Math.cos(dragonAngle) * 13.5;
      const dZ = Math.sin(dragonAngle) * 10 - 6;
      const dY = 4.9 + Math.sin(elapsed * 1.4) * 0.65;
      dragon.root.position.set(dX, dY, dZ);
      dragon.root.rotation.y = -dragonAngle - Math.PI / 2;
      dragon.root.rotation.x = 0.24;
      animateDragon3D(dragon, elapsed, false);

      // Rising Embers InstancedMesh update
      for (let i = 0; i < EMBER_COUNT; i++) {
        const e = embersData[i];
        e.y += e.vy * dt;
        e.x += Math.sin(elapsed * 1.4 + e.phase) * 0.18 * dt;
        if (e.y > 6.5) {
          e.y = -0.6;
          e.x = (Math.random() - 0.5) * 14;
          e.z = (Math.random() - 0.5) * 12;
        }
        _dummy.position.set(e.x, e.y, e.z);
        _dummy.lookAt(camera.position);
        _dummy.scale.setScalar(e.scale);
        _dummy.updateMatrix();
        embersMesh.setMatrixAt(i, _dummy.matrix);
      }
      embersMesh.instanceMatrix.needsUpdate = true;

      if (composer) {
        composer.render();
        if (rawDt > 0.025 && rawDt < 0.25) {
          slowFrameStreak += 1;
          if (slowFrameStreak > 24) {
            composer.dispose();
            composer = null;
            bloomPass = null;
          }
        } else {
          slowFrameStreak = Math.max(0, slowFrameStreak - 1);
        }
      } else {
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        timerId = afterSoftwareDraw(renderer, frame);
      } else {
        rafId = requestAnimationFrame(frame);
      }
    };

    if (isSoftwareGl) {
      timerId = window.setTimeout(frame, 16);
    } else {
      rafId = requestAnimationFrame(frame);
    }

    return () => {
      disposed = true;
      syncRigRef.current = null;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      domEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      resizeObserver.disconnect();
      lavaSurface.dispose();
      tesseract.dispose();
      disposeObjectHierarchy(scene);
      composer?.dispose();
      bundle.dispose();
    };
  }, []);

  return (
    <div
      ref={mountRef}
      aria-label="Interactive 3D Dragon Spire HQ stage"
      className="fixed inset-0 h-full w-full cursor-grab active:cursor-grabbing"
    />
  );
}
