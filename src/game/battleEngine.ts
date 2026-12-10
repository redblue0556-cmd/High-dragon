import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { gameAudio } from './audio';
import { CHARACTERS, WEAPONS } from './catalog';
import { createRagdollFromCharacter, RagdollLimb } from './characterRenderer';
import { FourDTesseractField } from './fourDEffects';
import { ArenaMapDef, ARENA_MAPS, pickRandomMapId } from './maps';
import {
  animateDragon3D,
  animateFighter3DRig,
  buildDragon3D,
  buildFighter3DRig,
  buildRagdoll3DParts,
  buildWeapon3DMesh,
  Dragon3DRig,
  Fighter3DRig,
  getThrowWindupDuration,
  getWeaponThrowStyle,
  setFighterWeapon3D,
} from './threeModels';
import { createBiomeSurface } from './fx/index.js';
import {
  afterSoftwareDraw,
  computeUltraHdDpr,
  createJaggedMountainRidge,
  createStudioRenderer,
  createVolcanicSkyDome,
  disposeObjectHierarchy,
  getBasaltTextures,
  getGlacialIceTextures,
  getParticleGlowTexture,
  getSandstoneTextures,
  getWoodBridgeTextures,
} from './threeShared';
import { getStageDimensions, getStagePointerCoords } from './viewport';
import {
  AiDifficulty,
  BattleHudSnapshot,
  BattleMode,
  BattleSummary,
  CharacterId,
  HurtReactionKind,
  MapId,
  WeaponId,
} from './types';

export type CameraViewMode = '2.5D' | '3D' | '4D';

interface FighterState {
  id: 'P1' | 'P2';
  charId: CharacterId;
  x: number;
  y: number;
  airY: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  weaponId: WeaponId;
  hitFlash: number;
  throwSwing: number;
  hurtKind: HurtReactionKind;
  hurtTimer: number;
  hurtDuration: number;
  walkTimer: number;
  walkDuration: number;
  landedImpactDone: boolean;
  combo: number;
  stepsLeft: number;
  dot: { type: 'poison' | 'burn'; damage: number; turns: number } | null;
  lastShot: { angleDeg: number; powerPct: number } | null;
  ragdoll: RagdollLimb[] | null;
}

interface ProjectileState {
  owner: 'P1' | 'P2';
  weaponId: WeaponId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  bouncesLeft: number;
  trail: { x: number; y: number; alpha: number }[];
  launchX: number;
  active: boolean;
}

interface StuckWeapon {
  weaponId: WeaponId;
  x: number;
  y: number;
  angle: number;
}

interface DestructibleProp {
  id: string;
  kind: 'pillar' | 'crate';
  x: number;
  y: number;
  width: number;
  height: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  kind: 'spark' | 'smoke' | 'debris' | 'ember';
  angle: number;
  angVel: number;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

interface ShockwaveRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FourDWarpBurst {
  field: FourDTesseractField;
  life: number;
  maxLife: number;
}

interface LightningArc {
  points: { x: number; y: number }[];
  color: string;
  life: number;
  maxLife: number;
}

export interface BattleConfig {
  mode: BattleMode;
  aiDifficulty: AiDifficulty;
  p1CharId: CharacterId;
  p1WeaponId: WeaponId;
  p2CharId: CharacterId;
  p2WeaponId: WeaponId;
  mapId?: MapId;
  localSlot?: 'P1' | 'P2';
  initialWind?: number;
  onLocalFire?: (angleDeg: number, powerPct: number, weaponId: WeaponId) => void;
  onLocalSwitchWeapon?: (weaponId: WeaponId) => void;
  onLocalStepMove?: (dir: -1 | 1) => void;
  onLocalAimSync?: (angleDeg: number, powerPct: number, pulling: boolean) => void;
}

const WORLD_WIDTH = 2200;
const WORLD_HEIGHT = 960;
const GRAVITY = 780;
const MAX_LAUNCH_SPEED = 1320;
const METERS_PER_PX = 1 / 34;

// Convert 2D simulation coordinates -> Three.js 3D world space
const S = 0.03;
const to3DX = (px: number) => (px - 1100) * S;
const to3DY = (py: number) => (600 - py) * S;

const _dummy = new THREE.Object3D();
const _tmpVec = new THREE.Vector3();
const _tmpHandWorld = new THREE.Vector3();
const _tmpColor = new THREE.Color();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _pA = new THREE.Vector3();
const _pB = new THREE.Vector3();
const _diff = new THREE.Vector3();
const _tmpBreathTarget = new THREE.Vector3();

export class BattleEngine {
  private mountEl: HTMLElement;
  private overlayCanvas: HTMLCanvasElement;
  private overlayCtx: CanvasRenderingContext2D;
  private config: BattleConfig;
  private onHudUpdate: (hud: BattleHudSnapshot) => void;
  private onMatchComplete: (summary: BattleSummary) => void;

  // Three.js 3D Scene Architecture
  private rendererBundle!: ReturnType<typeof createStudioRenderer>;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private p1Rig!: Fighter3DRig;
  private p2Rig!: Fighter3DRig;
  private p1RagdollMeshes: THREE.Mesh[] | null = null;
  private p2RagdollMeshes: THREE.Mesh[] | null = null;
  private bridgePlanks: { mesh: THREE.Mesh; xPx: number }[] = [];
  private bridgeCableFrontSegments: { mesh: THREE.Mesh; t0: number; t1: number }[] = [];
  private bridgeCableBackSegments: { mesh: THREE.Mesh; t0: number; t1: number }[] = [];
  private bridgeHangers: { mesh: THREE.Mesh; xPx: number; z: number }[] = [];
  private propMeshes = new Map<string, THREE.Group>();
  private projectileMesh: THREE.Group | null = null;
  private projectileWeaponRendered: WeaponId | null = null;
  private projectileLight!: THREE.PointLight;
  private impactLight!: THREE.PointLight;
  private impactLightTimer = 0;
  private subBombletMeshes: THREE.Mesh[] = [];
  private stuckMeshes: THREE.Group[] = [];
  private aimDotInstanced!: THREE.InstancedMesh;
  private trailInstanced!: THREE.InstancedMesh;
  private particleInstanced!: THREE.InstancedMesh;
  private emberInstanced!: THREE.InstancedMesh;
  private shockwavePool: THREE.Mesh[] = [];
  private fireballPool: THREE.Mesh[] = [];
  private fireballCorePool: THREE.Mesh[] = [];
  private fireballs: {
    x: number;
    y: number;
    radius: number;
    maxRadius: number;
    color: string;
    life: number;
    maxLife: number;
  }[] = [];
  private scorchDecals: THREE.Mesh[] = [];
  private fourDWarpBursts: FourDWarpBurst[] = [];
  private dragonBackground!: Dragon3DRig;
  private dragonFinisher!: Dragon3DRig;
  private biomeFloor!: ReturnType<typeof createBiomeSurface>;
  private arenaTesseract!: FourDTesseractField;
  private mapDef!: ArenaMapDef;
  private resizeObserver: ResizeObserver | null = null;

  private rafId = 0;
  private timerId = 0;
  private lastTimestamp = 0;
  private worldTime = 0;
  private isPaused = false;
  private destroyed = false;

  // Camera Mode & Orbit
  private cameraMode: CameraViewMode = '2.5D';
  private camPos = new THREE.Vector3(-16, 6.2, 22);
  private camLook = new THREE.Vector3(-15, 2.2, 0);
  private userOrbitYaw = 0;
  private userOrbitPitch = 0;
  private isOrbitDragging = false;
  private orbitLast = { x: 0, y: 0 };

  // Turn & Simulation State
  private turn: 'P1' | 'P2' = 'P1';
  private phase: BattleHudSnapshot['phase'] = 'AIM';
  private round = 1;
  private wind = 1.8;
  private phaseTimer = 0;
  private pendingThrow: {
    shooterId: 'P1' | 'P2';
    angleDeg: number;
    powerPct: number;
    weaponId: WeaponId;
  } | null = null;
  private throwWindupTimer = 0;
  private throwWindupDuration = 1.04;
  private throwFollowTimer = 0;
  private hitstopTimer = 0;
  private chronoSlowTimer = 0;
  private slowMoTimer = 0;
  private slowMoDuration = 3.6;
  private finisherWinner: 'P1' | 'P2' | null = null;
  private finisherTarget: { x: number; y: number } | null = null;
  private timeScale = 1;
  private bannerText: string | null = 'ROUND 1';
  private bannerTimer = 1.4;
  private pendingServerWind: number | null = null;
  private remotePulling = false;
  private lastAimSyncSent = 0;
  private shotLandedHitThisTurn = false;
  private slowFrameStreak = 0;

  private p1!: FighterState;
  private p2!: FighterState;
  private projectile: ProjectileState | null = null;
  private subBomblets: ProjectileState[] = [];
  private stuckWeapons: StuckWeapon[] = [];
  private destructibles: DestructibleProp[] = [];
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private lightningArcs: LightningArc[] = [];
  private ambientEmbers: { x: number; y: number; z: number; vx: number; vy: number; r: number }[] = [];
  private dragonFlyX = -200;
  private bridgeSway = 0;
  private bridgeSwayVel = 0;

  // Camera 2D-space tracking target
  private camX = 320;
  private camY = 470;
  private camZoom = 1.0;
  private targetCamX = 320;
  private targetCamY = 470;
  private targetCamZoom = 1.0;
  private shakeIntensity = 0;

  // Aiming State
  private isDragging = false;
  private dragStart = { x: 0, y: 0 };
  private dragCurrent = { x: 0, y: 0 };
  private aimAngleDeg = 34;
  private aimPowerPct = 68;
  private keysHeld = new Set<string>();

  // AI State
  private aiThinkTimer = 0;
  private aiTargetAngle = 35;
  private aiTargetPower = 70;

  private stats = {
    p1DamageDealt: 0,
    p2DamageDealt: 0,
    p1Headshots: 0,
    p2Headshots: 0,
    p1ShotsHit: 0,
    p2ShotsHit: 0,
    p1ShotsFired: 0,
    p2ShotsFired: 0,
    destructiblesBroken: 0,
    maxDistanceMeters: 0,
    p2MaxDistanceMeters: 0,
  };
  private summaryDispatched = false;

  constructor(
    mountEl: HTMLElement,
    config: BattleConfig,
    onHudUpdate: (hud: BattleHudSnapshot) => void,
    onMatchComplete: (summary: BattleSummary) => void
  ) {
    this.mountEl = mountEl;
    this.config = config;
    this.onHudUpdate = onHudUpdate;
    this.onMatchComplete = onMatchComplete;

    // 1. Setup Three.js WebGL Studio Renderer
    this.rendererBundle = createStudioRenderer(mountEl, { exposure: 1.06, shadows: true });

    // 2. Attach lightweight crisp 2D projected overlay for floating damage text & slingshot indicator
    this.overlayCanvas = document.createElement('canvas');
    this.overlayCanvas.style.position = 'absolute';
    this.overlayCanvas.style.inset = '0';
    this.overlayCanvas.style.width = '100%';
    this.overlayCanvas.style.height = '100%';
    this.overlayCanvas.style.pointerEvents = 'none';
    this.overlayCanvas.style.zIndex = '5';
    mountEl.appendChild(this.overlayCanvas);
    this.overlayCtx = this.overlayCanvas.getContext('2d')!;
    this.handleResize();

    this.initMatch();
    this.initScene3D();
    this.bindEvents();
  }

  private initScene3D(): void {
    const { renderer, isSoftwareGl, envTexture } = this.rendererBundle;
    const m = this.mapDef;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(m.skyZenith);
    this.scene.fog = new THREE.FogExp2(m.fogColor, m.fogDensity);
    this.scene.environment = envTexture;

    const { width: w, height: h } = getStageDimensions(this.mountEl);
    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.2, 240);

    if (!isSoftwareGl) {
      const dpr = computeUltraHdDpr(w, h, false);
      const rt = new THREE.WebGLRenderTarget(
        Math.max(1, Math.floor(w * dpr)),
        Math.max(1, Math.floor(h * dpr)),
        {
          type: THREE.HalfFloatType,
          samples: renderer.capabilities.isWebGL2 ? 4 : 0,
        }
      );
      this.composer = new EffectComposer(renderer, rt);
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(w, h);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      // Subtle high-threshold bloom so glowing lava/magic pops without washing out fighters
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5))),
        0.16,
        0.28,
        0.92
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }

    // Biome-Themed Atmospheric Gradient Sky Dome
    this.scene.add(
      createVolcanicSkyDome(150, {
        zenith: m.skyZenith,
        mid: m.skyMid,
        ember: m.skyEmber,
        horizon: m.skyHorizon,
      })
    );

    // Biome Lighting & Underglow
    const hemi = new THREE.HemisphereLight(m.hemiSky, m.hemiGround, 0.82);
    const sunKey = new THREE.DirectionalLight(m.sunColor, m.sunIntensity);
    sunKey.position.set(14, 24, 18);
    if (!isSoftwareGl) {
      sunKey.castShadow = true;
      sunKey.shadow.mapSize.set(2048, 2048);
      sunKey.shadow.camera.near = 2;
      sunKey.shadow.camera.far = 80;
      sunKey.shadow.camera.left = -36;
      sunKey.shadow.camera.right = 36;
      sunKey.shadow.camera.top = 20;
      sunKey.shadow.camera.bottom = -20;
      sunKey.shadow.bias = -0.0006;
    }

    const chasmGlowL = new THREE.PointLight(m.chasmGlowColor, 20, 48);
    chasmGlowL.position.set(-8, -5.5, 2);
    const chasmGlowR = new THREE.PointLight(m.chasmGlowColor, 20, 48);
    chasmGlowR.position.set(8, -5.5, 2);

    this.projectileLight = new THREE.PointLight(0xfbbf24, 0, 20);
    this.impactLight = new THREE.PointLight(m.chasmGlowColor, 0, 32);
    this.scene.add(hemi, sunKey, chasmGlowL, chasmGlowR, this.projectileLight, this.impactLight);

    // 1. Cliff Platforms (Left & Right) with Biome-Specific PBR Textures & 3D Architecture
    const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const texPair =
      m.id === 'desert_oasis'
        ? getSandstoneTextures(maxAniso)
        : m.id === 'glacial_spire'
          ? getGlacialIceTextures(maxAniso)
          : getBasaltTextures(maxAniso);

    const cliffMat = new THREE.MeshStandardMaterial({
      map: texPair.map,
      bumpMap: texPair.bumpMap,
      bumpScale: 0.14,
      color: m.cliffTint,
      roughness: m.id === 'glacial_spire' ? 0.36 : 0.84,
      metalness: m.id === 'glacial_spire' ? 0.22 : 0.1,
    });
    const cragMat = new THREE.MeshStandardMaterial({
      map: texPair.map,
      bumpMap: texPair.bumpMap,
      bumpScale: 0.16,
      color: m.cragTint,
      roughness: m.id === 'glacial_spire' ? 0.32 : 0.88,
      metalness: m.id === 'glacial_spire' ? 0.26 : 0.08,
      flatShading: true,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: m.steelTint,
      metalness: 0.76,
      roughness: 0.32,
    });

    // Multi-part procedural 3D biome landmarks (Palm Trees, Ice Crystal Spires, Volcanic Monoliths)
    const buildOasisPalmTree = (scale: number, leanDir: number) => {
      const tree = new THREE.Group();
      const trunkMat = new THREE.MeshStandardMaterial({ color: '#6b4423', roughness: 0.88, metalness: 0.04 });
      const frondMat = new THREE.MeshStandardMaterial({
        color: '#2d7a3e',
        roughness: 0.62,
        metalness: 0.06,
        side: THREE.DoubleSide,
      });
      const cocoMat = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.75 });
      const segHeights = 5;
      let curX = 0;
      let curY = 0;
      for (let s = 0; s < segHeights; s++) {
        const rBot = (0.22 - s * 0.025) * scale;
        const rTop = (0.19 - s * 0.022) * scale;
        const segH = 0.72 * scale;
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH, 8), trunkMat);
        seg.position.set(curX + leanDir * s * 0.08 * scale, curY + segH * 0.5, 0);
        seg.rotation.z = -leanDir * (0.08 + s * 0.04);
        seg.castShadow = !isSoftwareGl;
        tree.add(seg);
        curX += leanDir * (0.09 + s * 0.04) * scale;
        curY += segH * 0.94;
      }
      // Crown coconuts & radiating palm fronds
      for (let c = 0; c < 3; c++) {
        const ca = (c / 3) * Math.PI * 2;
        const coco = new THREE.Mesh(new THREE.SphereGeometry(0.14 * scale, 8, 6), cocoMat);
        coco.position.set(curX + Math.cos(ca) * 0.16 * scale, curY - 0.08 * scale, Math.sin(ca) * 0.16 * scale);
        tree.add(coco);
      }
      for (let f = 0; f < 7; f++) {
        const fa = (f / 7) * Math.PI * 2;
        const frondGroup = new THREE.Group();
        frondGroup.position.set(curX, curY, 0);
        frondGroup.rotation.y = fa;
        const blade = new THREE.Mesh(new THREE.ConeGeometry(0.28 * scale, 1.95 * scale, 4), frondMat);
        blade.scale.set(1.2, 1, 0.18);
        blade.rotation.z = -Math.PI * 0.38;
        blade.position.set(0.95 * scale, 0.12 * scale, 0);
        frondGroup.add(blade);
        tree.add(frondGroup);
      }
      return tree;
    };

    const buildGlacialCrystalCluster = (scale: number) => {
      const cluster = new THREE.Group();
      const iceMat = new THREE.MeshStandardMaterial({
        color: '#bae6fd',
        emissive: '#0284c7',
        emissiveIntensity: 0.25,
        roughness: 0.16,
        metalness: 0.28,
        flatShading: true,
      });
      const specs = [
        { x: 0, z: 0, h: 3.4, r: 0.42, tiltX: 0.04, tiltZ: -0.05 },
        { x: -0.35, z: 0.25, h: 2.3, r: 0.28, tiltX: 0.22, tiltZ: 0.18 },
        { x: 0.38, z: -0.18, h: 2.0, r: 0.26, tiltX: -0.18, tiltZ: -0.24 },
      ];
      for (const sp of specs) {
        const spire = new THREE.Mesh(new THREE.ConeGeometry(sp.r * scale, sp.h * scale, 5), iceMat);
        spire.position.set(sp.x * scale, sp.h * scale * 0.48, sp.z * scale);
        spire.rotation.set(sp.tiltX, sp.x * 2, sp.tiltZ);
        spire.castShadow = !isSoftwareGl;
        cluster.add(spire);
      }
      return cluster;
    };

    const rockGeo = new THREE.DodecahedronGeometry(1.4, 0);
    const makeCliff = (centerX: number) => {
      const g = new THREE.Group();
      const top = new THREE.Mesh(new THREE.BoxGeometry(20.5, 9, 10), cliffMat);
      top.position.set(centerX, -4.26, 0);
      top.receiveShadow = true;
      top.castShadow = !isSoftwareGl;
      g.add(top);

      const rim = new THREE.Mesh(new THREE.BoxGeometry(21, 0.52, 10.4), cliffMat);
      rim.position.set(centerX, -0.02, 0);
      rim.receiveShadow = true;
      g.add(rim);

      const chasmSide = centerX < 0 ? 1 : -1;
      for (let i = 0; i < 9; i++) {
        const rx = centerX + chasmSide * (8.8 - i * 0.9) + Math.sin(i * 3.1) * 0.8;
        const ry = -1.6 - (i % 3) * 1.9;
        const rz = (i % 2 === 0 ? 4.2 : -4.2) + (i % 3 === 0 ? -0.6 : 0.6);
        const crag = new THREE.Mesh(rockGeo, cragMat);
        crag.position.set(rx, ry, rz);
        crag.scale.set(1.3 + (i % 3) * 0.55, 1.5 + (i % 4) * 0.6, 1.1 + (i % 2) * 0.45);
        crag.rotation.set(i * 0.6, i * 1.3, i * 0.4);
        crag.receiveShadow = true;
        g.add(crag);
      }

      for (let j = 0; j < 4; j++) {
        const edgeCrag = new THREE.Mesh(rockGeo, cragMat);
        edgeCrag.position.set(centerX + chasmSide * 10.1, -1.4 - j * 1.9, -3.2 + j * 2.1);
        edgeCrag.scale.set(0.85, 1.45, 1.5);
        edgeCrag.rotation.set(j * 0.5, j * 0.9, 0.25);
        g.add(edgeCrag);
      }

      // Biome-Specific 3D Scenery & Landmark Beacons
      const bx = centerX < 0 ? centerX - 6.8 : centerX + 6.8;
      if (m.id === 'desert_oasis') {
        // Sandstone Sun Obelisk + Oasis Palm Trees framing cliff back edge
        const obeliskBase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 1.1), cliffMat);
        obeliskBase.position.set(bx, 0.48, -3.4);
        const obeliskShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.44, 3.1, 4), cragMat);
        obeliskShaft.rotation.y = Math.PI / 4;
        obeliskShaft.position.set(bx, 2.2, -3.4);
        const sunPyramid = new THREE.Mesh(
          new THREE.ConeGeometry(0.32, 0.55, 4),
          new THREE.MeshStandardMaterial({ color: '#f59e0b', metalness: 0.75, roughness: 0.25 })
        );
        sunPyramid.rotation.y = Math.PI / 4;
        sunPyramid.position.set(bx, 4.02, -3.4);
        g.add(obeliskBase, obeliskShaft, sunPyramid);

        const palmMain = buildOasisPalmTree(1.05, centerX < 0 ? 1 : -1);
        palmMain.position.set(centerX + (centerX < 0 ? -4.2 : 4.2), 0.24, -4.1);
        const palmSide = buildOasisPalmTree(0.82, centerX < 0 ? -1 : 1);
        palmSide.position.set(centerX + (centerX < 0 ? -8.6 : 8.6), 0.24, -2.5);
        g.add(palmMain, palmSide);
      } else if (m.id === 'glacial_spire') {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.52, 2.1, 8), cragMat);
        post.position.set(bx, 1.25, -3.3);
        const crystal = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.68, 0),
          new THREE.MeshStandardMaterial({
            color: m.beaconColor,
            emissive: m.beaconColor,
            emissiveIntensity: 0.55,
            roughness: 0.16,
            metalness: 0.32,
          })
        );
        crystal.scale.set(0.75, 1.75, 0.75);
        crystal.position.set(bx, 3.25, -3.3);
        g.add(post, crystal);

        const clusterA = buildGlacialCrystalCluster(1.1);
        clusterA.position.set(centerX + (centerX < 0 ? -4.4 : 4.4), 0.24, -4.2);
        const clusterB = buildGlacialCrystalCluster(0.78);
        clusterB.position.set(centerX + (centerX < 0 ? -8.8 : 8.8), 0.24, -2.4);
        g.add(clusterA, clusterB);
      } else {
        // Volcanic Maw: Basalt Brazier Pillar + Obsidian Spires
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.52, 2.4, 8), cragMat);
        post.position.set(bx, 1.38, -3.3);
        const cradle = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.3, 0.32, 8), steelMat);
        cradle.position.set(bx, 2.62, -3.3);
        const outerFlame = new THREE.Mesh(
          new THREE.ConeGeometry(0.36, 0.88, 7),
          new THREE.MeshBasicMaterial({ color: m.beaconColor, transparent: true, opacity: 0.76 })
        );
        outerFlame.position.set(bx, 3.05, -3.3);
        const innerFlame = new THREE.Mesh(
          new THREE.ConeGeometry(0.18, 0.58, 6),
          new THREE.MeshBasicMaterial({ color: m.beaconCore })
        );
        innerFlame.position.set(bx, 2.95, -3.3);

        const obsSpire = new THREE.Mesh(new THREE.ConeGeometry(0.68, 3.8, 5), cragMat);
        obsSpire.position.set(centerX + (centerX < 0 ? -4.2 : 4.2), 2.1, -4.4);
        obsSpire.rotation.z = centerX < 0 ? -0.14 : 0.14;
        g.add(post, cradle, outerFlame, innerFlame, obsSpire);
      }

      const bLight = new THREE.PointLight(m.beaconColor, 3.2, 16);
      bLight.position.set(bx, 3.4, -3.3);
      g.add(bLight);
      return g;
    };

    this.scene.add(makeCliff(-26.8), makeCliff(26.8));

    // 2. Suspension Bridge across Chasm
    const { map: woodMap, bumpMap: woodBump } = getWoodBridgeTextures(isSoftwareGl ? 1 : 4);
    const woodMat = new THREE.MeshStandardMaterial({
      map: woodMap,
      bumpMap: woodBump,
      bumpScale: 0.08,
      color: m.bridgeWoodTint,
      roughness: 0.78,
      metalness: 0.1,
    });

    for (const sx of [-16.9, 16.9]) {
      for (const sz of [-1.75, 1.75]) {
        const stanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 3.6, 8), steelMat);
        stanchion.position.set(sx, 1.65, sz);
        stanchion.castShadow = !isSoftwareGl;
        const finial = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.72, 6), steelMat);
        finial.position.set(sx, 3.8, sz);
        this.scene.add(stanchion, finial);
      }
    }

    const numPlanks = 24;
    const plankGeo = new THREE.BoxGeometry(1.28, 0.24, 3.4);
    for (let i = 0; i < numPlanks; i++) {
      const px = 545 + ((i + 0.5) / numPlanks) * (1655 - 545);
      const plank = new THREE.Mesh(plankGeo, woodMat);
      plank.castShadow = !isSoftwareGl;
      plank.receiveShadow = true;
      plank.position.set(to3DX(px), to3DY(this.getGroundYAt(px)) - 0.12, 0);
      this.scene.add(plank);
      this.bridgePlanks.push({ mesh: plank, xPx: px });
    }

    const segCount = 16;
    const cableSegGeo = new THREE.CylinderGeometry(0.055, 0.055, 1, 6);
    for (let i = 0; i < segCount; i++) {
      const t0 = i / segCount;
      const t1 = (i + 1) / segCount;
      const segF = new THREE.Mesh(cableSegGeo, steelMat);
      const segB = new THREE.Mesh(cableSegGeo, steelMat);
      this.scene.add(segF, segB);
      this.bridgeCableFrontSegments.push({ mesh: segF, t0, t1 });
      this.bridgeCableBackSegments.push({ mesh: segB, t0, t1 });
    }

    const hangerGeo = new THREE.CylinderGeometry(0.025, 0.025, 1, 5);
    for (let i = 1; i < segCount; i += 2) {
      const xPx = 540 + (i / segCount) * (1660 - 540);
      for (const sz of [-1.72, 1.72]) {
        const hanger = new THREE.Mesh(hangerGeo, steelMat);
        this.scene.add(hanger);
        this.bridgeHangers.push({ mesh: hanger, xPx, z: sz });
      }
    }

    // 3. Flowing GLSL Biome Chasm Surface (lava.js / ice.js / water.js / astral.js)
    const segs = isSoftwareGl ? 36 : 72;
    this.biomeFloor = createBiomeSurface(m.riverMode, {
      width: 155,
      depth: 76,
      segsX: segs,
      segsY: Math.round(segs * 0.55),
    });
    this.biomeFloor.mesh.position.set(0, to3DY(842), -10);
    this.scene.add(this.biomeFloor.mesh);

    // 4. Layered Procedural Jagged Mountain Ranges (Biome Palette)
    const midRidge = createJaggedMountainRidge({
      width: 155,
      depth: 22,
      maxHeight: 20,
      segX: 84,
      segZ: 14,
      seed: 1.4,
      peakColor: m.mountainPeak,
      slopeColor: m.mountainSlope,
      emberColor: m.mountainEmber,
    });
    midRidge.position.set(0, to3DY(842) - 0.5, -28);
    this.scene.add(midRidge);

    const farRidge = createJaggedMountainRidge({
      width: 195,
      depth: 28,
      maxHeight: 27,
      segX: 90,
      segZ: 14,
      seed: 4.8,
      peakColor: m.mountainPeak,
      slopeColor: m.mountainSlope,
      emberColor: m.mountainEmber,
    });
    farRidge.position.set(6, to3DY(842) - 0.5, -48);
    this.scene.add(farRidge);

    // 5. High-Altitude 4D Chrono-Astrolabe Relic (subtle in normal view, vivid in 4D view)
    this.arenaTesseract = new FourDTesseractField({
      radius: 3.4,
      primaryHex: m.coreColor,
      secondaryHex: m.beaconCore,
      showRings: true,
    });
    this.arenaTesseract.group.position.set(0, 14.5, -34);
    this.arenaTesseract.setOpacity(0.1);
    this.scene.add(this.arenaTesseract.group);

    // 6. Destructible Cover Props (Pillars & Volatile Bridge Core)
    this.rebuildDestructibleMeshes();

    // 7. 3D Fighters (P1 & P2)
    this.p1Rig = buildFighter3DRig(this.p1.charId, this.p1.weaponId);
    this.p1Rig.root.scale.set(1.15, 1.15, 1.15);
    this.p2Rig = buildFighter3DRig(this.p2.charId, this.p2.weaponId);
    this.p2Rig.root.scale.set(-1.15, 1.15, 1.15);
    this.scene.add(this.p1Rig.root, this.p2Rig.root);

    // 8. 3D Dragons (Background patrol + Finisher Dragon)
    this.dragonBackground = buildDragon3D();
    this.dragonBackground.root.scale.setScalar(0.95);
    this.scene.add(this.dragonBackground.root);

    this.dragonFinisher = buildDragon3D();
    this.dragonFinisher.root.scale.setScalar(1.55);
    this.dragonFinisher.root.visible = false;
    this.scene.add(this.dragonFinisher.root);

    // 9. Instanced Aim Trajectory Dots (18 glowing spheres)
    const dotGeo = new THREE.SphereGeometry(0.11, 8, 8);
    const dotMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.aimDotInstanced = new THREE.InstancedMesh(dotGeo, dotMat, 18);
    this.aimDotInstanced.frustumCulled = false;
    this.scene.add(this.aimDotInstanced);

    // 10. Instanced Projectile Flame/Energy Trail Orbs (max 28)
    const trailGeo = new THREE.SphereGeometry(0.2, 8, 8);
    const trailMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.trailInstanced = new THREE.InstancedMesh(trailGeo, trailMat, 28);
    this.trailInstanced.frustumCulled = false;
    this.scene.add(this.trailInstanced);

    // 11. Instanced Combat Particles (Faceted Shards/Sparks/Debris/Embers — max 240)
    const ptGeo = new THREE.OctahedronGeometry(0.17, 0);
    const ptMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.94 });
    this.particleInstanced = new THREE.InstancedMesh(ptGeo, ptMat, 240);
    this.particleInstanced.frustumCulled = false;
    this.scene.add(this.particleInstanced);

    // 12. Instanced Ambient Rising Embers / Falling Snow / Sunlit Oasis Motes
    const ambGeo = new THREE.PlaneGeometry(0.22, 0.22);
    const ambMat = new THREE.MeshBasicMaterial({
      map: getParticleGlowTexture(),
      color: m.emberColor,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.emberInstanced = new THREE.InstancedMesh(ambGeo, ambMat, this.ambientEmbers.length);
    this.emberInstanced.frustumCulled = false;
    this.scene.add(this.emberInstanced);

    // Pre-compile WebGL shaders before first combat frame to eliminate micro-stutter
    if (!isSoftwareGl) {
      renderer.compile(this.scene, this.camera);
    }
  }

  private rebuildDestructibleMeshes(): void {
    for (const grp of this.propMeshes.values()) {
      this.scene.remove(grp);
      disposeObjectHierarchy(grp);
    }
    this.propMeshes.clear();

    const { map: basaltMap } = getBasaltTextures(1);
    const { map: woodMap } = getWoodBridgeTextures(1);
    const m = this.mapDef;

    for (const prop of this.destructibles) {
      const grp = new THREE.Group();
      const w3 = prop.width * S;
      const h3 = prop.height * S;
      if (prop.kind === 'pillar') {
        const mat = new THREE.MeshStandardMaterial({
          map: basaltMap,
          color: m.cliffTint,
          roughness: 0.82,
          metalness: 0.15,
        });
        const col = new THREE.Mesh(new THREE.BoxGeometry(w3, h3, 1.8), mat);
        col.position.y = h3 / 2;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(w3 * 1.25, 0.25, 2.05), mat);
        cap.position.y = h3;
        const rune = new THREE.Mesh(
          new THREE.BoxGeometry(w3 * 0.4, h3 * 0.45, 1.86),
          new THREE.MeshBasicMaterial({ color: m.pillarAccent })
        );
        rune.position.y = h3 * 0.55;
        grp.add(col, cap, rune);
      } else {
        const mat = new THREE.MeshStandardMaterial({
          map: woodMap,
          color: '#b45309',
          roughness: 0.72,
          metalness: 0.16,
        });
        const crate = new THREE.Mesh(new THREE.BoxGeometry(w3, h3, w3), mat);
        crate.position.y = h3 / 2;
        const trim = new THREE.Mesh(
          new THREE.BoxGeometry(w3 * 1.06, 0.2, w3 * 1.06),
          new THREE.MeshStandardMaterial({ color: m.steelTint, metalness: 0.75, roughness: 0.35 })
        );
        trim.position.y = h3 * 0.5;
        const coreBand = new THREE.Mesh(
          new THREE.BoxGeometry(w3 * 1.08, 0.32, w3 * 0.42),
          new THREE.MeshBasicMaterial({ color: m.coreColor })
        );
        coreBand.position.y = h3 * 0.5;
        grp.add(crate, trim, coreBand);
      }
      grp.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = !this.rendererBundle.isSoftwareGl;
          obj.receiveShadow = true;
        }
      });
      grp.position.set(to3DX(prop.x), to3DY(prop.y), 0);
      this.scene.add(grp);
      this.propMeshes.set(prop.id, grp);
    }
  }

  private initMatch(): void {
    const resolvedMapId = this.config.mapId ?? pickRandomMapId();
    this.mapDef = ARENA_MAPS[resolvedMapId];

    const p1Def = CHARACTERS[this.config.p1CharId];
    const p2Def = CHARACTERS[this.config.p2CharId];

    this.p1 = {
      id: 'P1',
      charId: this.config.p1CharId,
      x: 295,
      y: this.getGroundYAt(295),
      airY: 0,
      vx: 0,
      vy: 0,
      facing: 1,
      hp: p1Def.maxHp,
      maxHp: p1Def.maxHp,
      weaponId: this.config.p1WeaponId,
      hitFlash: 0,
      throwSwing: 0,
      hurtKind: 'none',
      hurtTimer: 0,
      hurtDuration: 0.65,
      walkTimer: 0,
      walkDuration: 0.28,
      landedImpactDone: true,
      combo: 0,
      stepsLeft: 2,
      dot: null,
      lastShot: null,
      ragdoll: null,
    };

    this.p2 = {
      id: 'P2',
      charId: this.config.p2CharId,
      x: 1905,
      y: this.getGroundYAt(1905),
      airY: 0,
      vx: 0,
      vy: 0,
      facing: -1,
      hp: p2Def.maxHp,
      maxHp: p2Def.maxHp,
      weaponId: this.config.p2WeaponId,
      hitFlash: 0,
      throwSwing: 0,
      hurtKind: 'none',
      hurtTimer: 0,
      hurtDuration: 0.65,
      walkTimer: 0,
      walkDuration: 0.28,
      landedImpactDone: true,
      combo: 0,
      stepsLeft: 2,
      dot: null,
      lastShot: null,
      ragdoll: null,
    };

    this.destructibles = [
      {
        id: 'pillar_left',
        kind: 'pillar',
        x: 680,
        y: this.getGroundYAt(680),
        width: 44,
        height: 112,
        hp: 75,
        maxHp: 75,
        hitFlash: 0,
      },
      {
        id: 'crate_mid',
        kind: 'crate',
        x: 1100,
        y: this.getGroundYAt(1100),
        width: 50,
        height: 50,
        hp: 45,
        maxHp: 45,
        hitFlash: 0,
      },
      {
        id: 'pillar_right',
        kind: 'pillar',
        x: 1510,
        y: this.getGroundYAt(1510),
        width: 44,
        height: 116,
        hp: 75,
        maxHp: 75,
        hitFlash: 0,
      },
    ];

    const snowFall = this.mapDef.riverMode === 'glacier';
    this.ambientEmbers = Array.from({ length: 58 }, () => ({
      x: Math.random() * WORLD_WIDTH,
      y: 120 + Math.random() * 720,
      z: (Math.random() - 0.5) * 18,
      vx: (Math.random() - 0.5) * 28,
      vy: snowFall ? 22 + Math.random() * 36 : -25 - Math.random() * 45,
      r: 0.7 + Math.random() * 1.1,
    }));

    this.turn = 'P1';
    this.phase =
      this.config.mode === 'ONLINE_MABAR' && this.config.localSlot === 'P2'
        ? 'REMOTE_WAIT'
        : 'AIM';
    this.round = 1;
    this.bannerText = `${this.mapDef.name.toUpperCase()} · ROUND 1`;
    this.bannerTimer = 1.9;
    this.wind =
      this.config.initialWind !== undefined ? this.config.initialWind : this.rollWind();
    const focusStart =
      this.config.mode === 'ONLINE_MABAR' && this.config.localSlot === 'P2' ? this.p2 : this.p1;
    this.camX = focusStart.x + focusStart.facing * 210;
    this.camY = 470;
    this.camZoom = 1.05;
    this.emitHud();
  }

  private getGroundYAt(x: number): number {
    if (x < 540) return 592;
    if (x > 1660) return 592;
    const t = (x - 540) / (1660 - 540);
    const sag = Math.sin(t * Math.PI) * (34 + this.bridgeSway);
    return 596 + sag;
  }

  private rollWind(): number {
    const raw = (Math.random() * 14 - 7) * this.mapDef.windBias;
    return Math.round(raw * 10) / 10;
  }

  public start(): void {
    this.lastTimestamp = performance.now();
    const tick = () => {
      if (this.destroyed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const clampedDt = Math.min(Math.max(rawDt, 0), 0.05);
      this.update(clampedDt);
      this.render3D(clampedDt);

      // Adaptive performance guard: drop postprocessing bloom if device drops below ~40 FPS
      if (this.composer && !this.rendererBundle.isSoftwareGl) {
        if (rawDt > 0.025 && rawDt < 0.25) {
          this.slowFrameStreak += 1;
          if (this.slowFrameStreak > 24) {
            this.composer.dispose();
            this.composer = null;
            this.bloomPass = null;
          }
        } else {
          this.slowFrameStreak = Math.max(0, this.slowFrameStreak - 1);
        }
      }

      if (this.rendererBundle.isSoftwareGl) {
        this.timerId = afterSoftwareDraw(this.rendererBundle.renderer, tick);
      } else {
        this.rafId = requestAnimationFrame(tick);
      }
    };
    if (this.rendererBundle.isSoftwareGl) {
      this.timerId = window.setTimeout(tick, 16);
    } else {
      this.rafId = requestAnimationFrame(tick);
    }
  }

  public dispose(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    clearTimeout(this.timerId);
    this.unbindEvents();
    this.biomeFloor?.dispose();
    this.arenaTesseract.dispose();
    for (const b of this.fourDWarpBursts) b.field.dispose();
    disposeObjectHierarchy(this.scene);
    this.composer?.dispose();
    this.rendererBundle.dispose();
    if (this.overlayCanvas.parentNode === this.mountEl) {
      this.mountEl.removeChild(this.overlayCanvas);
    }
  }

  public setCameraMode(mode: CameraViewMode): void {
    this.cameraMode = mode;
    this.userOrbitYaw = 0;
    this.userOrbitPitch = 0;
  }

  public getCameraMode(): CameraViewMode {
    return this.cameraMode;
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
    this.emitHud();
  }

  private canLocalControl(): boolean {
    if (this.phase !== 'AIM') return false;
    if (this.config.mode === 'VS_AI' && this.turn === 'P2') return false;
    if (this.config.mode === 'ONLINE_MABAR' && this.turn !== this.config.localSlot) return false;
    return true;
  }

  public switchPlayerWeapon(weaponId: WeaponId): void {
    if (!this.canLocalControl()) return;
    const active = this.turn === 'P1' ? this.p1 : this.p2;
    active.weaponId = weaponId;
    setFighterWeapon3D(this.turn === 'P1' ? this.p1Rig : this.p2Rig, weaponId);
    gameAudio.playBladeClink();
    if (this.config.mode === 'ONLINE_MABAR') {
      this.config.onLocalSwitchWeapon?.(weaponId);
    }
    this.emitHud();
  }

  public applyRemoteWeaponSwitch(slot: 'P1' | 'P2', weaponId: WeaponId): void {
    const fighter = slot === 'P1' ? this.p1 : this.p2;
    fighter.weaponId = weaponId;
    setFighterWeapon3D(slot === 'P1' ? this.p1Rig : this.p2Rig, weaponId);
    this.emitHud();
  }

  public applyRemoteAim(slot: 'P1' | 'P2', angleDeg: number, powerPct: number, pulling: boolean): void {
    if (this.turn !== slot || this.phase !== 'REMOTE_WAIT') return;
    this.aimAngleDeg = angleDeg;
    this.aimPowerPct = powerPct;
    this.remotePulling = pulling;
  }

  public applyRemoteShot(
    owner: 'P1' | 'P2',
    angleDeg: number,
    powerPct: number,
    weaponId: WeaponId,
    nextWind: number
  ): void {
    const shooter = owner === 'P1' ? this.p1 : this.p2;
    shooter.weaponId = weaponId;
    setFighterWeapon3D(owner === 'P1' ? this.p1Rig : this.p2Rig, weaponId);
    this.pendingServerWind = nextWind;
    this.remotePulling = false;
    this.fireProjectile(owner, angleDeg, powerPct, true);
  }

  public setPendingServerWind(wind: number): void {
    this.pendingServerWind = wind;
  }

  public stepMove(dir: -1 | 1): void {
    if (this.isPaused || !this.canLocalControl()) return;
    const active = this.turn === 'P1' ? this.p1 : this.p2;
    if (active.stepsLeft <= 0) return;
    active.stepsLeft -= 1;
    active.vx = dir * 165;
    active.walkDuration = 0.28;
    active.walkTimer = 0.28;
    gameAudio.playStoneImpact(false);
    if (this.config.mode === 'ONLINE_MABAR') {
      this.config.onLocalStepMove?.(dir);
    }
    this.emitHud();
  }

  public applyRemoteStepMove(slot: 'P1' | 'P2', dir: -1 | 1): void {
    const f = slot === 'P1' ? this.p1 : this.p2;
    f.stepsLeft = Math.max(0, f.stepsLeft - 1);
    f.vx = dir * 165;
    f.walkDuration = 0.28;
    f.walkTimer = 0.28;
    gameAudio.playStoneImpact(false);
    this.emitHud();
  }

  public nudgeAim(deltaAngle: number, deltaPower: number): void {
    if (this.isPaused || !this.canLocalControl()) return;
    this.aimAngleDeg = Math.round(Math.max(4, Math.min(82, this.aimAngleDeg + deltaAngle)));
    this.aimPowerPct = Math.round(Math.max(15, Math.min(100, this.aimPowerPct + deltaPower)));
    gameAudio.playAimTensionTick(this.aimPowerPct);
    if (this.config.mode === 'ONLINE_MABAR') {
      this.config.onLocalAimSync?.(this.aimAngleDeg, this.aimPowerPct, false);
    }
    this.emitHud();
  }

  public triggerManualFire(): void {
    if (this.isPaused || !this.canLocalControl()) return;
    this.fireProjectile(this.turn, this.aimAngleDeg, this.aimPowerPct);
  }

  private handleResize = () => {
    const { width: w, height: h } = getStageDimensions(this.mountEl);
    const isSw = this.rendererBundle.isSoftwareGl;
    const dpr = computeUltraHdDpr(w, h, isSw);
    this.overlayCanvas.width = Math.floor(w * dpr);
    this.overlayCanvas.height = Math.floor(h * dpr);
    this.overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (this.camera) {
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.rendererBundle.renderer.setPixelRatio(dpr);
      this.rendererBundle.renderer.setSize(w, h);
      this.composer?.setPixelRatio(dpr);
      this.composer?.setSize(w, h);
      this.bloomPass?.setSize(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
    }
  };

  private handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private handlePointerDown = (e: PointerEvent) => {
    if (this.isPaused) return;
    const local = getStagePointerCoords(this.mountEl, e.clientX, e.clientY);
    if (e.button === 2 || e.shiftKey) {
      this.isOrbitDragging = true;
      this.orbitLast = { x: local.x, y: local.y };
      this.mountEl.setPointerCapture(e.pointerId);
      return;
    }
    if (!this.canLocalControl()) return;
    this.isDragging = true;
    this.dragStart = { x: local.x, y: local.y };
    this.dragCurrent = { ...this.dragStart };
    this.mountEl.setPointerCapture(e.pointerId);
    gameAudio.playBladeClink();
    this.emitHud();
  };

  private handlePointerMove = (e: PointerEvent) => {
    const local = getStagePointerCoords(this.mountEl, e.clientX, e.clientY);
    if (this.isOrbitDragging) {
      const dx = local.x - this.orbitLast.x;
      const dy = local.y - this.orbitLast.y;
      this.orbitLast = { x: local.x, y: local.y };
      this.userOrbitYaw = THREE.MathUtils.clamp(this.userOrbitYaw - dx * 0.006, -1.1, 1.1);
      this.userOrbitPitch = THREE.MathUtils.clamp(this.userOrbitPitch + dy * 0.004, -0.35, 0.65);
      return;
    }

    if (!this.isDragging) return;
    const { height: mountH } = getStageDimensions(this.mountEl);
    this.dragCurrent = { x: local.x, y: local.y };

    const active = this.turn === 'P1' ? this.p1 : this.p2;
    const dx = this.dragStart.x - this.dragCurrent.x;
    const dy = this.dragStart.y - this.dragCurrent.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 8) {
      const maxDragDist = Math.max(92, Math.min(165, mountH * 0.36));
      const dirX = dx * active.facing;
      const clampedX = Math.max(8, dirX);
      const rawAngle = (Math.atan2(-dy, clampedX) * 180) / Math.PI;
      const nextAngle = Math.round(Math.max(4, Math.min(82, rawAngle)));
      const nextPower = Math.round(Math.max(15, Math.min(100, (dist / maxDragDist) * 100)));
      if (nextAngle !== this.aimAngleDeg || nextPower !== this.aimPowerPct) {
        gameAudio.playAimTensionTick(nextPower);
      }
      this.aimAngleDeg = nextAngle;
      this.aimPowerPct = nextPower;
      if (this.config.mode === 'ONLINE_MABAR') {
        const now = performance.now();
        if (now - this.lastAimSyncSent > 80) {
          this.lastAimSyncSent = now;
          this.config.onLocalAimSync?.(this.aimAngleDeg, this.aimPowerPct, true);
        }
      }
      this.emitHud();
    }
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (this.isOrbitDragging) {
      this.isOrbitDragging = false;
      if (this.mountEl.hasPointerCapture(e.pointerId)) {
        this.mountEl.releasePointerCapture(e.pointerId);
      }
      return;
    }
    if (!this.isDragging) return;
    this.isDragging = false;
    if (this.mountEl.hasPointerCapture(e.pointerId)) {
      this.mountEl.releasePointerCapture(e.pointerId);
    }
    const dist = Math.hypot(
      this.dragStart.x - this.dragCurrent.x,
      this.dragStart.y - this.dragCurrent.y
    );
    if (dist > 18 && this.canLocalControl()) {
      this.fireProjectile(this.turn, this.aimAngleDeg, this.aimPowerPct);
    } else {
      if (this.config.mode === 'ONLINE_MABAR') {
        this.config.onLocalAimSync?.(this.aimAngleDeg, this.aimPowerPct, false);
      }
      this.emitHud();
    }
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (this.isPaused) return;
    this.keysHeld.add(e.code);
    if ((e.code === 'Space' || e.code === 'Enter') && this.canLocalControl()) {
      e.preventDefault();
      this.fireProjectile(this.turn, this.aimAngleDeg, this.aimPowerPct);
    } else if (e.code === 'KeyQ' && this.canLocalControl()) {
      e.preventDefault();
      this.stepMove(-1);
    } else if (e.code === 'KeyE' && this.canLocalControl()) {
      e.preventDefault();
      this.stepMove(1);
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keysHeld.delete(e.code);
  };

  private handleBlur = () => {
    this.keysHeld.clear();
    this.isDragging = false;
    this.isOrbitDragging = false;
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    this.resizeObserver = new ResizeObserver(this.handleResize);
    this.resizeObserver.observe(this.mountEl);
    this.mountEl.addEventListener('contextmenu', this.handleContextMenu);
    this.mountEl.addEventListener('pointerdown', this.handlePointerDown);
    this.mountEl.addEventListener('pointermove', this.handlePointerMove);
    this.mountEl.addEventListener('pointerup', this.handlePointerUp);
    this.mountEl.addEventListener('pointercancel', this.handlePointerUp);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.mountEl.removeEventListener('contextmenu', this.handleContextMenu);
    this.mountEl.removeEventListener('pointerdown', this.handlePointerDown);
    this.mountEl.removeEventListener('pointermove', this.handlePointerMove);
    this.mountEl.removeEventListener('pointerup', this.handlePointerUp);
    this.mountEl.removeEventListener('pointercancel', this.handlePointerUp);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
  }

  private fireProjectile(
    shooterId: 'P1' | 'P2',
    angleDeg: number,
    powerPct: number,
    fromRemote = false
  ): void {
    const shooter = shooterId === 'P1' ? this.p1 : this.p2;
    const weapon = WEAPONS[shooter.weaponId];
    if (this.config.mode === 'ONLINE_MABAR' && !fromRemote) {
      this.config.onLocalFire?.(angleDeg, powerPct, shooter.weaponId);
    }

    this.aimAngleDeg = angleDeg;
    this.aimPowerPct = powerPct;
    this.pendingThrow = {
      shooterId,
      angleDeg,
      powerPct,
      weaponId: shooter.weaponId,
    };
    const throwStyle = getWeaponThrowStyle(shooter.weaponId);
    this.throwWindupDuration = getThrowWindupDuration(shooter.weaponId);
    this.throwWindupTimer = 0;
    this.throwFollowTimer = 0;
    this.phase = 'THROW_WINDUP';
    gameAudio.playThrowCharge(weapon.category, throwStyle);
    this.emitHud();
  }

  private launchPendingProjectile(): void {
    if (!this.pendingThrow) return;
    const { shooterId, angleDeg, powerPct, weaponId } = this.pendingThrow;
    this.pendingThrow = null;

    const shooter = shooterId === 'P1' ? this.p1 : this.p2;
    const weapon = WEAPONS[weaponId];

    const rad = (angleDeg * Math.PI) / 180;
    const speed = MAX_LAUNCH_SPEED * (powerPct / 100) * weapon.speedMultiplier;
    const launchX = shooter.x + shooter.facing * 26;
    const launchY = shooter.y - 78;

    this.projectile = {
      owner: shooterId,
      weaponId,
      x: launchX,
      y: launchY,
      vx: Math.cos(rad) * speed * shooter.facing,
      vy: -Math.sin(rad) * speed,
      angle: shooter.facing === 1 ? -rad : Math.PI + rad,
      bouncesLeft: weapon.bounces,
      trail: [],
      launchX: shooter.x,
      active: true,
    };

    shooter.throwSwing = 1;
    shooter.lastShot = { angleDeg: Math.round(angleDeg), powerPct: Math.round(powerPct) };
    this.shotLandedHitThisTurn = false;
    if (shooterId === 'P1') this.stats.p1ShotsFired += 1;
    else this.stats.p2ShotsFired += 1;

    // Kinetic release shockwave & radiant energy burst from weapon hand
    this.spawnBurst(launchX, launchY, weapon.coreColor, 18, 'spark');
    this.spawnShockwave(launchX, launchY, 44, weapon.coreColor);
    this.impactLight.position.set(to3DX(launchX), to3DY(launchY), 1.4);
    this.impactLight.color.set(weapon.coreColor);
    this.impactLightTimer = 0.2;
    this.shakeIntensity = Math.max(this.shakeIntensity, 4.5);

    this.throwFollowTimer = 0.54;
    this.phase = 'PROJECTILE';
    gameAudio.playThrowWhoosh(weapon.category, powerPct);
    this.emitHud();
  }

  private planAiTurn(): void {
    const weapon = WEAPONS[this.p2.weaponId];
    const dx = Math.abs(this.p2.x - this.p1.x);
    const desiredAngle = 28 + Math.random() * 24;
    const rad = (desiredAngle * Math.PI) / 180;
    const effG = GRAVITY * weapon.gravityScale * this.mapDef.gravityScale;
    const sin2 = Math.max(0.35, Math.sin(2 * rad));
    let vIdeal = Math.sqrt((dx * effG) / sin2);
    const windAssist = -this.wind * 24 * weapon.windFactor;
    vIdeal -= windAssist * 0.7;

    const idealPower = (vIdeal / (MAX_LAUNCH_SPEED * weapon.speedMultiplier)) * 100;
    const spread =
      this.config.aiDifficulty === 'Acolyte'
        ? 11
        : this.config.aiDifficulty === 'Warlord'
          ? 6
          : 2.5;
    this.aiTargetAngle = Math.max(12, Math.min(72, desiredAngle + (Math.random() - 0.5) * spread));
    this.aiTargetPower = Math.max(32, Math.min(98, idealPower + (Math.random() - 0.5) * spread * 1.1));
    this.aimAngleDeg = this.aiTargetAngle;
    this.aimPowerPct = this.aiTargetPower;
    this.phase = 'AI_THINKING';
    this.aiThinkTimer = 0.95;
    this.emitHud();
  }

  private update(rawDt: number): void {
    if (this.isPaused) return;
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= rawDt;
      return;
    }

    if (this.chronoSlowTimer > 0) {
      this.chronoSlowTimer = Math.max(0, this.chronoSlowTimer - rawDt);
    }

    if (this.phase === 'FINISHER_SLOWMO') {
      this.slowMoTimer -= rawDt;
      this.timeScale = 0.24;
      if (this.slowMoTimer <= 0) {
        this.phase = 'FINISHED';
        this.timeScale = 1;
        this.dispatchMatchSummary();
        this.emitHud();
      }
    } else if (this.chronoSlowTimer > 0) {
      this.timeScale = 0.42;
    } else {
      this.timeScale = 1;
    }

    const dt = rawDt * this.timeScale;
    this.worldTime += dt;

    if (this.bannerTimer > 0) {
      this.bannerTimer -= rawDt;
      if (this.bannerTimer <= 0) {
        this.bannerText = null;
        this.emitHud();
      }
    }

    if (this.phase === 'FINISHER_SLOWMO' && this.finisherTarget) {
      const p = Math.min(1, Math.max(0, 1 - this.slowMoTimer / this.slowMoDuration));
      if (p > 0.2 && Math.random() < 0.72) {
        const focus = this.p1.hp <= 0 ? this.p1.ragdoll?.[0] : this.p2.ragdoll?.[0];
        const fx = focus ? focus.x : this.finisherTarget.x;
        const fy = focus ? focus.y : this.finisherTarget.y - 24;
        const isMist = Math.random() < 0.55;
        this.particles.push({
          x: fx + (Math.random() - 0.5) * 76,
          y: fy + (Math.random() - 0.5) * 42,
          z: (Math.random() - 0.5) * 32,
          vx: (Math.random() - 0.5) * (isMist ? 55 : 90),
          vy: isMist ? -35 - Math.random() * 55 : -80 - Math.random() * 140,
          vz: (Math.random() - 0.5) * 50,
          size: isMist ? 0.48 + Math.random() * 0.42 : 0.2 + Math.random() * 0.2,
          color: isMist
            ? Math.random() > 0.45
              ? '#ea580c'
              : '#78350f'
            : Math.random() > 0.4
              ? '#f97316'
              : '#fef08a',
          alpha: isMist ? 0.45 : 0.95,
          life: isMist ? 0.85 : 0.55,
          maxLife: isMist ? 0.85 : 0.55,
          gravity: isMist ? -35 : -120,
          kind: isMist ? 'smoke' : 'ember',
          angle: Math.random() * Math.PI,
          angVel: isMist ? 1.8 : 6,
        });
      }
    }

    if (this.canLocalControl()) {
      let changed = false;
      if (this.keysHeld.has('ArrowUp') || this.keysHeld.has('KeyW')) {
        this.aimAngleDeg = Math.min(82, this.aimAngleDeg + 42 * rawDt);
        changed = true;
      }
      if (this.keysHeld.has('ArrowDown') || this.keysHeld.has('KeyS')) {
        this.aimAngleDeg = Math.max(4, this.aimAngleDeg - 42 * rawDt);
        changed = true;
      }
      if (this.keysHeld.has('ArrowRight') || this.keysHeld.has('KeyD')) {
        this.aimPowerPct = Math.min(100, this.aimPowerPct + 48 * rawDt);
        changed = true;
      }
      if (this.keysHeld.has('ArrowLeft') || this.keysHeld.has('KeyA')) {
        this.aimPowerPct = Math.max(15, this.aimPowerPct - 48 * rawDt);
        changed = true;
      }
      if (changed) this.emitHud();
    }

    if (this.phase === 'AI_THINKING') {
      this.aiThinkTimer -= rawDt;
      if (this.aiThinkTimer <= 0) {
        this.fireProjectile('P2', this.aiTargetAngle, this.aiTargetPower);
      }
    }

    for (const f of [this.p1, this.p2]) {
      f.hitFlash = Math.max(0, f.hitFlash - rawDt * 4.5);
      f.throwSwing = Math.max(0, f.throwSwing - dt * 1.85);
      if (f.walkTimer > 0) {
        f.walkTimer = Math.max(0, f.walkTimer - dt);
      }

      if (f.hurtTimer > 0) {
        f.hurtTimer = Math.max(0, f.hurtTimer - dt);
        if (f.hurtTimer <= 0) {
          f.hurtKind = 'none';
        }
      }

      // Horizontal knockback / step movement clamped strictly within safe cliff platform
      if (Math.abs(f.vx) > 1 || f.airY < 0 || f.vy !== 0) {
        const minX = f.id === 'P1' ? 115 : 1685;
        const maxX = f.id === 'P1' ? 515 : 2085;
        f.x = THREE.MathUtils.clamp(f.x + f.vx * dt, minX, maxX);

        if (f.airY < 0 || f.vy !== 0) {
          f.vy += GRAVITY * this.mapDef.gravityScale * dt;
          f.airY += f.vy * dt;
          if (f.airY >= 0) {
            f.airY = 0;
            f.vy = 0;
            f.vx *= 0.35;
            if (!f.landedImpactDone) {
              f.landedImpactDone = true;
              gameAudio.playStoneImpact(false);
              this.spawnBurst(f.x, f.y, '#94a3b8', 14, 'debris');
              this.shakeIntensity = Math.max(this.shakeIntensity, 5);
            }
          }
        } else {
          f.vx *= Math.exp(-8.5 * dt);
          if (Math.abs(f.vx) < 4) f.vx = 0;
        }
        f.y = this.getGroundYAt(f.x);
      }

      if (f.ragdoll) {
        this.updateRagdoll(f.ragdoll, dt);
      }
    }

    for (const prop of this.destructibles) {
      prop.hitFlash = Math.max(0, prop.hitFlash - rawDt * 5);
    }

    if (this.throwFollowTimer > 0) {
      this.throwFollowTimer = Math.max(0, this.throwFollowTimer - rawDt);
    }

    if (this.phase === 'THROW_WINDUP' && this.pendingThrow) {
      this.throwWindupTimer += dt;
      const shooter = this.pendingThrow.shooterId === 'P1' ? this.p1 : this.p2;
      const shooterRig = this.pendingThrow.shooterId === 'P1' ? this.p1Rig : this.p2Rig;
      const weapon = WEAPONS[this.pendingThrow.weaponId];
      const charDef = CHARACTERS[shooter.charId];
      const throwStyle = getWeaponThrowStyle(this.pendingThrow.weaponId);
      const w = Math.min(1, this.throwWindupTimer / Math.max(0.01, this.throwWindupDuration));

      if (throwStyle === 'aura') {
        // Compute real-time 3D weapon hand position in simulation coordinates (zero GC)
        shooterRig.weaponMount.getWorldPosition(_tmpHandWorld);
        const handX = _tmpHandWorld.x / S + 1100;
        const handY = 600 - _tmpHandWorld.y / S;
        const handZ = _tmpHandWorld.z / S;

        // Subtle aura motes channeled from body core to weapon hand
        if (Math.random() < 0.72) {
          const fromChest = w > 0.2;
          const ang = Math.random() * Math.PI * 2;
          const dist = fromChest ? 8 + Math.random() * 14 : 22 + Math.random() * 28;
          const sx = shooter.x + Math.cos(ang) * dist;
          const sy = shooter.y - (fromChest ? 52 : 34) + Math.sin(ang) * dist * 0.55;
          const sz = (Math.random() - 0.5) * 18;
          const tTravel = fromChest ? 0.2 : 0.25;
          this.particles.push({
            x: sx,
            y: sy,
            z: sz,
            vx: (handX - sx) / tTravel,
            vy: (handY - sy) / tTravel,
            vz: (handZ - sz) / tTravel,
            size: fromChest ? 0.14 + Math.random() * 0.08 : 0.1 + Math.random() * 0.08,
            color: fromChest ? weapon.coreColor : charDef.accentHex,
            alpha: 0.78,
            life: tTravel,
            maxLife: tTravel,
            gravity: 0,
            kind: 'ember',
            angle: Math.random() * Math.PI,
            angVel: 9,
          });
        }
      } else if (w > 0.68 && Math.random() < 0.35) {
        // Grounded physical foot-plant dust during explosive spear/knife/axe/ordnance throw
        this.particles.push({
          x: shooter.x + (Math.random() - 0.5) * 18,
          y: shooter.y - 2,
          z: (Math.random() - 0.5) * 10,
          vx: -shooter.facing * (35 + Math.random() * 45),
          vy: -12 - Math.random() * 20,
          vz: (Math.random() - 0.5) * 18,
          size: 0.14 + Math.random() * 0.1,
          color: '#a8a29e',
          alpha: 0.48,
          life: 0.28,
          maxLife: 0.28,
          gravity: 40,
          kind: 'smoke',
          angle: Math.random() * Math.PI,
          angVel: 3,
        });
      }

      if (this.throwWindupTimer >= this.throwWindupDuration) {
        this.launchPendingProjectile();
      }
    }

    if (this.phase === 'PROJECTILE' && this.projectile?.active) {
      this.updateProjectile(dt);
    }
    this.updateSubBomblets(dt);

    if (this.phase === 'EFFECT_WAIT') {
      this.phaseTimer -= rawDt;
      if (
        this.phaseTimer <= 0 &&
        this.subBomblets.length === 0 &&
        this.p1.hurtTimer <= 0 &&
        this.p2.hurtTimer <= 0
      ) {
        this.advanceTurn();
      }
    }

    const springAccel = -this.bridgeSway * 52 - this.bridgeSwayVel * 5.2;
    this.bridgeSwayVel += springAccel * dt;
    this.bridgeSway += this.bridgeSwayVel * dt;

    for (const prop of this.destructibles) {
      prop.y = this.getGroundYAt(prop.x);
    }

    this.updateParticles(dt);
    this.updateShockwaves(dt);
    this.updateFireballs(dt);
    if (this.impactLightTimer > 0) {
      this.impactLightTimer = Math.max(0, this.impactLightTimer - rawDt);
    }
    this.updateFourDWarpBursts(rawDt);
    this.updateLightningArcs(dt);
    this.updateFloatingTexts(dt);

    this.dragonFlyX += dt * 55;
    if (this.dragonFlyX > WORLD_WIDTH + 340) this.dragonFlyX = -320;

    const snowFall = this.mapDef.riverMode === 'glacier';
    for (const e of this.ambientEmbers) {
      e.x += (e.vx + this.wind * 7) * dt;
      e.y += e.vy * dt;
      if (snowFall && e.y > 830) {
        e.y = 80;
        e.x = Math.random() * WORLD_WIDTH;
      } else if (!snowFall && e.y < 80) {
        e.y = 820;
        e.x = Math.random() * WORLD_WIDTH;
      }
      if (e.x < 0) e.x = WORLD_WIDTH;
      if (e.x > WORLD_WIDTH) e.x = 0;
    }

    this.updateCamera(rawDt);
  }

  private updateCamera(dt: number): void {
    const activeShooter = this.turn === 'P1' ? this.p1 : this.p2;
    const isThrowSpotlight =
      this.phase === 'THROW_WINDUP' ||
      (this.phase === 'PROJECTILE' && this.throwFollowTimer > 0.14);

    if (this.phase === 'FINISHER_SLOWMO' || this.phase === 'FINISHED') {
      const loser = this.p1.hp <= 0 ? this.p1 : this.p2;
      const focus = loser.ragdoll ? loser.ragdoll[0] : loser;
      this.targetCamX = focus.x - 40;
      this.targetCamY = Math.min(520, focus.y - 100);
      this.targetCamZoom = 1.25;
    } else if (isThrowSpotlight) {
      // Aesthetic Close-Up Hero & Body-to-Weapon Aura Channeling Spotlight
      this.targetCamX = activeShooter.x - activeShooter.facing * 5;
      this.targetCamY = activeShooter.y - 48;
      this.targetCamZoom = 1.6;
    } else if (this.phase === 'PROJECTILE' && this.projectile) {
      this.targetCamX = this.projectile.x + this.projectile.vx * 0.14;
      this.targetCamY = Math.min(540, Math.max(250, this.projectile.y));
      this.targetCamZoom = 0.94;
    } else {
      this.targetCamX = activeShooter.x + activeShooter.facing * 260;
      this.targetCamY = 465;
      this.targetCamZoom = 1.05;
    }

    const camRate = isThrowSpotlight ? 14.5 : 5.5;
    const lerp = 1 - Math.exp(-camRate * dt);
    this.camX += (this.targetCamX - this.camX) * lerp;
    this.camY += (this.targetCamY - this.camY) * lerp;
    this.camZoom += (this.targetCamZoom - this.camZoom) * lerp;
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 26);

    // Subtle dramatic telephoto FOV spotlight during throw channeling -> smooth reset
    const desiredFov = isThrowSpotlight ? 35 : 44;
    const nextFov = THREE.MathUtils.damp(this.camera.fov, desiredFov, isThrowSpotlight ? 10 : 7, dt);
    if (Math.abs(nextFov - this.camera.fov) > 0.02) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }

    // Map camera target cleanly to 3D Eye & Look vectors according to CameraViewMode
    const lookX = to3DX(this.camX);
    const lookY = to3DY(this.camY);
    const desiredEye = _tmpVec;

    if (isThrowSpotlight && this.cameraMode !== '4D') {
      const w = Math.min(1, this.throwWindupTimer / Math.max(0.01, this.throwWindupDuration));
      const shooter3DX = to3DX(activeShooter.x);
      const shooter3DY = to3DY(activeShooter.y);
      desiredEye.set(
        shooter3DX + activeShooter.facing * (3.6 - w * 1.4),
        shooter3DY + 1.85 + w * 0.4,
        8.2 - w * 1.1
      );
    } else if (this.cameraMode === '2.5D') {
      const distZ = 24 / Math.max(0.75, this.camZoom);
      desiredEye.set(
        lookX + Math.sin(this.userOrbitYaw) * 8,
        lookY + 2.6 + Math.sin(this.userOrbitPitch) * 6,
        distZ
      );
    } else if (this.cameraMode === '3D') {
      const shooter3D = to3DX(activeShooter.x);
      if (this.phase === 'PROJECTILE' && this.projectile) {
        desiredEye.set(
          to3DX(this.projectile.x) - activeShooter.facing * 7.5,
          Math.max(1.5, to3DY(this.projectile.y) + 2.4),
          9.5
        );
      } else {
        desiredEye.set(
          shooter3D - activeShooter.facing * 9.5 + Math.sin(this.userOrbitYaw) * 5,
          4.2 + this.userOrbitPitch * 5,
          10.5
        );
      }
    } else {
      // '4D' Orbital Dimensional Panorama View
      const orbitA = this.worldTime * 0.16 + this.userOrbitYaw;
      desiredEye.set(
        Math.sin(orbitA) * 34,
        14.5 + Math.sin(this.worldTime * 0.3) * 2.5 + this.userOrbitPitch * 8,
        Math.cos(orbitA) * 34
      );
    }

    const eyeDamp = isThrowSpotlight ? 13.5 : 5.5;
    this.camPos.x = THREE.MathUtils.damp(this.camPos.x, desiredEye.x, eyeDamp, dt);
    this.camPos.y = THREE.MathUtils.damp(this.camPos.y, desiredEye.y, eyeDamp, dt);
    this.camPos.z = THREE.MathUtils.damp(this.camPos.z, desiredEye.z, eyeDamp, dt);

    const targetLookX = this.cameraMode === '4D' ? lookX * 0.3 : lookX;
    const targetLookY = this.cameraMode === '4D' ? 1.5 : lookY;
    const lookDamp = isThrowSpotlight ? 14.5 : 6.5;
    this.camLook.x = THREE.MathUtils.damp(this.camLook.x, targetLookX, lookDamp, dt);
    this.camLook.y = THREE.MathUtils.damp(this.camLook.y, targetLookY, lookDamp, dt);
    this.camLook.z = 0;

    const shake3D = this.shakeIntensity * 0.02;
    this.camera.position.set(
      this.camPos.x + (Math.random() - 0.5) * shake3D,
      this.camPos.y + (Math.random() - 0.5) * shake3D,
      this.camPos.z
    );
    this.camera.lookAt(this.camLook);
  }

  private updateProjectile(dt: number): void {
    const p = this.projectile!;
    const weapon = WEAPONS[p.weaponId];
    const subSteps = 3;
    const stepDt = dt / subSteps;

    for (let s = 0; s < subSteps; s++) {
      if (!p.active) break;

      const windAccel = this.wind * 42 * weapon.windFactor;
      p.vx += windAccel * stepDt;
      p.vy += GRAVITY * weapon.gravityScale * this.mapDef.gravityScale * stepDt;
      p.x += p.vx * stepDt;
      p.y += p.vy * stepDt;

      if (weapon.spinRate > 0) {
        p.angle += weapon.spinRate * stepDt * (p.vx >= 0 ? 1 : -1);
      } else {
        p.angle = Math.atan2(p.vy, p.vx);
      }

      if (p.x < -120 || p.x > WORLD_WIDTH + 120 || p.y > WORLD_HEIGHT + 120) {
        p.active = false;
        this.phase = 'EFFECT_WAIT';
        this.phaseTimer = 0.55;
        this.spawnFloatingText(Math.max(120, Math.min(WORLD_WIDTH - 120, p.x)), 620, 'MISS', '#94a3b8', 1.0);
        return;
      }

      if (p.x >= 542 && p.x <= 1658 && p.y >= 842) {
        p.active = false;
        gameAudio.playMagmaSplash();
        this.spawnBurst(p.x, 842, this.mapDef.coreColor, 28, 'ember');
        this.spawnFireball(p.x, 838, 62, this.mapDef.coreColor);
        this.spawnShockwave(p.x, 842, 72, this.mapDef.coreColor);
        this.phase = 'EFFECT_WAIT';
        this.phaseTimer = 0.55;
        this.spawnFloatingText(p.x, 790, this.mapDef.abyssLabel, this.mapDef.coreColor, 0.95);
        return;
      }

      const target = p.owner === 'P1' ? this.p2 : this.p1;
      const hitResult = this.checkFighterHit(p.x, p.y, target);
      if (hitResult) {
        this.resolveImpactOnFighter(p, target, hitResult.zone);
        return;
      }

      for (let i = 0; i < this.destructibles.length; i++) {
        const prop = this.destructibles[i];
        if (
          p.x >= prop.x - prop.width / 2 &&
          p.x <= prop.x + prop.width / 2 &&
          p.y >= prop.y - prop.height &&
          p.y <= prop.y
        ) {
          this.resolveImpactOnProp(p, i);
          return;
        }
      }

      const groundY = this.getGroundYAt(p.x);
      if (p.y >= groundY) {
        if (p.bouncesLeft > 0) {
          p.bouncesLeft -= 1;
          p.y = groundY - 2;
          p.vy = -Math.abs(p.vy) * 0.52;
          p.vx *= 0.72;
          gameAudio.playStoneImpact(false);
          this.spawnBurst(p.x, groundY, '#7dd3fc', 8, 'spark');
        } else {
          this.resolveImpactOnGround(p, groundY);
          return;
        }
      }
    }

    p.trail.push({ x: p.x, y: p.y, alpha: 1 });
    if (p.trail.length > 26) p.trail.shift();
    for (const tr of p.trail) tr.alpha *= 0.91;

    if (p.weaponId === 'dragon_fireball' || p.weaponId === 'mini_rocket' || p.weaponId === 'hellfire_skull') {
      this.particles.push({
        x: p.x,
        y: p.y,
        z: (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * 40,
        vy: -20 - Math.random() * 40,
        vz: (Math.random() - 0.5) * 30,
        size: 0.14 + Math.random() * 0.16,
        color: p.weaponId === 'mini_rocket' ? '#cbd5e1' : weapon.coreColor,
        alpha: 0.85,
        life: 0.35,
        maxLife: 0.35,
        gravity: -30,
        kind: p.weaponId === 'mini_rocket' ? 'smoke' : 'ember',
        angle: 0,
        angVel: 4,
      });
    }
  }

  private checkFighterHit(
    px: number,
    py: number,
    f: FighterState
  ): { zone: 'HEAD' | 'TORSO' | 'LEGS' } | null {
    const headDist = Math.hypot(px - f.x, py - (f.y - 96));
    if (headDist <= 18) return { zone: 'HEAD' };
    if (Math.abs(px - f.x) <= 21 && py >= f.y - 84 && py <= f.y - 40) return { zone: 'TORSO' };
    if (Math.abs(px - f.x) <= 22 && py > f.y - 40 && py <= f.y) return { zone: 'LEGS' };
    return null;
  }

  private spawn4DWarpBurst(x: number, y: number, primaryHex: string, secondaryHex: string, radius = 2.6): void {
    const field = new FourDTesseractField({
      radius,
      primaryHex,
      secondaryHex,
      showRings: true,
    });
    field.group.position.set(to3DX(x), to3DY(y), 0);
    this.scene.add(field.group);
    this.fourDWarpBursts.push({ field, life: 1.05, maxLife: 1.05 });
  }

  private updateFourDWarpBursts(dt: number): void {
    for (let i = this.fourDWarpBursts.length - 1; i >= 0; i--) {
      const b = this.fourDWarpBursts[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.scene.remove(b.field.group);
        b.field.dispose();
        this.fourDWarpBursts.splice(i, 1);
        continue;
      }
      const p = 1 - b.life / b.maxLife;
      b.field.setOpacity(Math.max(0, 1 - p));
      b.field.group.scale.setScalar(0.65 + p * 1.1);
      b.field.update(this.worldTime * 3.5, 2.2);
    }
  }

  private addStuckWeapon3D(weaponId: WeaponId, x: number, y: number, angle: number): void {
    const mesh = buildWeapon3DMesh(weaponId);
    mesh.scale.setScalar(0.85);
    mesh.position.set(to3DX(x), to3DY(y), 0);
    mesh.rotation.z = -angle;
    this.scene.add(mesh);
    this.stuckMeshes.push(mesh);
    if (this.stuckMeshes.length > 18) {
      const old = this.stuckMeshes.shift()!;
      this.scene.remove(old);
      disposeObjectHierarchy(old);
    }
  }

  private applyHitReaction(
    target: FighterState,
    sourceX: number,
    damage: number,
    isHeadshot: boolean,
    blastRadius: number
  ): void {
    const pushDir: -1 | 1 =
      Math.abs(target.x - sourceX) < 18
        ? target.id === 'P1'
          ? -1
          : 1
        : target.x >= sourceX
          ? 1
          : -1;

    if (isHeadshot || damage >= 34 || blastRadius >= 60) {
      target.hurtKind = 'salto';
      target.hurtDuration = 1.48;
      target.hurtTimer = 1.48;
      target.vx = pushDir * 245;
      target.vy = -420;
      target.landedImpactDone = false;
    } else if (damage >= 20 || blastRadius > 0) {
      target.hurtKind = 'knockdown';
      target.hurtDuration = 1.18;
      target.hurtTimer = 1.18;
      target.vx = pushDir * 175;
      target.vy = -210;
      target.landedImpactDone = false;
    } else {
      target.hurtKind = 'stagger';
      target.hurtDuration = 0.65;
      target.hurtTimer = 0.65;
      target.vx = pushDir * 115;
      target.vy = -65;
      target.landedImpactDone = true;
    }
    this.spawnBurst(target.x, target.y - 24, '#cbd5e1', 8, 'smoke');
  }

  private resolveImpactOnFighter(
    p: ProjectileState,
    target: FighterState,
    zone: 'HEAD' | 'TORSO' | 'LEGS'
  ): void {
    p.active = false;
    const shooter = p.owner === 'P1' ? this.p1 : this.p2;
    const shooterDef = CHARACTERS[shooter.charId];
    const weapon = WEAPONS[p.weaponId];

    if (!this.shotLandedHitThisTurn && target.id !== shooter.id) {
      shooter.combo += 1;
      this.shotLandedHitThisTurn = true;
    }

    const isHeadshot = zone === 'HEAD';
    let zoneMult = isHeadshot ? shooterDef.critMultiplier : zone === 'TORSO' ? 1.0 : 0.82;
    if (shooter.charId === 'ignis' && weapon.category === 'Mystical') zoneMult *= 1.2;
    const comboMult = shooter.combo >= 2 ? 1 + Math.min(3, shooter.combo - 1) * 0.15 : 1;

    const totalDamage = Math.round(weapon.damage * zoneMult * comboMult);
    target.hp = Math.max(0, target.hp - totalDamage);
    target.hitFlash = 1;

    if (weapon.dotType && weapon.dotDamage) {
      target.dot = { type: weapon.dotType, damage: weapon.dotDamage, turns: 2 };
    }

    const distMeters = Math.round(Math.abs(target.x - p.launchX) * METERS_PER_PX);
    if (p.owner === 'P1') {
      this.stats.p1DamageDealt += totalDamage;
      this.stats.p1ShotsHit += 1;
      if (isHeadshot) this.stats.p1Headshots += 1;
      this.stats.maxDistanceMeters = Math.max(this.stats.maxDistanceMeters, distMeters);
    } else {
      this.stats.p2DamageDealt += totalDamage;
      this.stats.p2ShotsHit += 1;
      if (isHeadshot) this.stats.p2Headshots += 1;
      this.stats.p2MaxDistanceMeters = Math.max(this.stats.p2MaxDistanceMeters, distMeters);
    }

    this.hitstopTimer = isHeadshot ? 0.055 : 0.035;
    this.shakeIntensity = weapon.blastRadius > 0 ? 18 : isHeadshot ? 14 : 8;

    if (isHeadshot) {
      this.chronoSlowTimer = 0.55;
      this.spawn4DWarpBurst(p.x, p.y, '#fbbf24', shooterDef.accentHex, 2.3);
    }

    this.triggerElementalImpactFx(p.weaponId, p.x, p.y, weapon.blastRadius, weapon.coreColor);

    if (weapon.blastRadius > 0) {
      gameAudio.playExplosion();
      this.spawnFireball(p.x, p.y, weapon.blastRadius * 0.9, weapon.coreColor);
      this.spawnBurst(p.x, p.y, weapon.coreColor, 34, 'spark');
      this.spawnBurst(p.x, p.y, '#475569', 16, 'smoke');
      this.spawnShockwave(p.x, p.y, weapon.blastRadius * 1.25, weapon.coreColor);
      if (p.weaponId === 'cluster_bomb') this.spawnClusterBomblets(p);
    } else {
      gameAudio.playBodyHit(isHeadshot);
      this.spawnFireball(p.x, p.y, isHeadshot ? 48 : 30, isHeadshot ? '#fbbf24' : weapon.coreColor);
      this.spawnBurst(p.x, p.y, isHeadshot ? '#fbbf24' : '#ef4444', 22, 'spark');
      this.stuckWeapons.push({ weaponId: p.weaponId, x: p.x, y: p.y, angle: p.angle });
      this.addStuckWeapon3D(p.weaponId, p.x, p.y, p.angle);
    }

    this.spawnFloatingText(
      target.x,
      target.y - 115,
      isHeadshot ? `HEADSHOT -${totalDamage}!` : `-${totalDamage}`,
      isHeadshot ? '#fbbf24' : '#f87171',
      isHeadshot ? 1.35 : 1.05
    );
    if (shooter.combo >= 2) {
      this.spawnFloatingText(shooter.x, shooter.y - 135, `COMBO x${shooter.combo}!`, '#38bdf8', 1.15);
    }

    if (target.hp <= 0) {
      this.triggerFinisher(target, p.vx * 0.45 + target.facing * -220, -240);
    } else {
      this.applyHitReaction(target, p.launchX, totalDamage, isHeadshot, weapon.blastRadius);
      this.phase = 'EFFECT_WAIT';
      this.phaseTimer = 0.85;
    }
    this.emitHud();
  }

  private resolveImpactOnProp(p: ProjectileState, propIdx: number): void {
    p.active = false;
    const prop = this.destructibles[propIdx];
    const weapon = WEAPONS[p.weaponId];
    prop.hp -= weapon.destructPower;
    prop.hitFlash = 1;

    if (weapon.blastRadius > 0) {
      this.spawnFireball(p.x, p.y, weapon.blastRadius * 0.85, weapon.coreColor);
      this.spawnShockwave(p.x, p.y, weapon.blastRadius, weapon.coreColor);
      this.applySplashDamage(p.x, p.y, weapon.blastRadius, weapon.damage * 0.7, p.owner);
      gameAudio.playExplosion();
    }

    if (prop.hp <= 0) {
      const grp = this.propMeshes.get(prop.id);
      if (grp) {
        this.scene.remove(grp);
        disposeObjectHierarchy(grp);
        this.propMeshes.delete(prop.id);
      }
      this.destructibles.splice(propIdx, 1);
      this.stats.destructiblesBroken += 1;
      gameAudio.playStoneImpact(true);
      this.shakeIntensity = 14;
      this.spawnBurst(
        prop.x,
        prop.y - prop.height * 0.5,
        prop.kind === 'pillar' ? this.mapDef.pillarAccent : this.mapDef.coreColor,
        26,
        'debris'
      );

      if (prop.kind === 'crate') {
        gameAudio.playExplosion();
        this.shakeIntensity = 20;
        this.spawnFireball(prop.x, prop.y - 25, 115, this.mapDef.coreColor);
        this.spawnShockwave(prop.x, prop.y - 25, 130, this.mapDef.coreColor);
        this.applySplashDamage(prop.x, prop.y - 25, 135, 28, p.owner);
        this.spawnFloatingText(prop.x, prop.y - prop.height - 14, 'CORE BLAST!', this.mapDef.coreColor, 1.25);
      } else {
        this.spawnFloatingText(prop.x, prop.y - prop.height - 10, 'SHATTERED!', '#fbbf24', 1.1);
      }
    } else {
      gameAudio.playStoneImpact(false);
      this.shakeIntensity = 7;
      this.spawnBurst(p.x, p.y, '#cbd5e1', 12, 'debris');
      if (weapon.blastRadius === 0) {
        this.stuckWeapons.push({ weaponId: p.weaponId, x: p.x, y: p.y, angle: p.angle });
        this.addStuckWeapon3D(p.weaponId, p.x, p.y, p.angle);
      }
    }

    if (this.p1.hp <= 0 || this.p2.hp <= 0) return;
    this.phase = 'EFFECT_WAIT';
    this.phaseTimer = 0.7;
    this.emitHud();
  }

  private resolveImpactOnGround(p: ProjectileState, groundY: number): void {
    p.active = false;
    const weapon = WEAPONS[p.weaponId];

    if (weapon.blastRadius > 0) {
      gameAudio.playExplosion();
      this.shakeIntensity = 15;
      this.spawnFireball(p.x, groundY, weapon.blastRadius * 0.92, weapon.coreColor);
      this.addScorchDecal(p.x, groundY, weapon.blastRadius * 0.65);
      this.spawnBurst(p.x, groundY, weapon.coreColor, 32, 'spark');
      this.spawnBurst(p.x, groundY, '#64748b', 14, 'smoke');
      this.spawnShockwave(p.x, groundY, weapon.blastRadius * 1.18, weapon.coreColor);
      this.triggerElementalImpactFx(p.weaponId, p.x, groundY, weapon.blastRadius, weapon.coreColor);
      if (p.x >= 540 && p.x <= 1660) this.bridgeSwayVel += 120;
      if (p.weaponId === 'cluster_bomb') this.spawnClusterBomblets(p);
      this.applySplashDamage(p.x, groundY, weapon.blastRadius, weapon.damage * 0.75, p.owner);
    } else {
      gameAudio.playStoneImpact(false);
      this.shakeIntensity = 5;
      this.spawnBurst(p.x, groundY, '#94a3b8', 12, 'debris');
      this.triggerElementalImpactFx(p.weaponId, p.x, groundY, 0, weapon.coreColor);
      if (p.x >= 540 && p.x <= 1660) this.bridgeSwayVel += 45;
      const angle = Math.atan2(p.vy, p.vx);
      this.stuckWeapons.push({ weaponId: p.weaponId, x: p.x, y: groundY - 4, angle });
      this.addStuckWeapon3D(p.weaponId, p.x, groundY - 4, angle);
    }

    if (this.p1.hp <= 0 || this.p2.hp <= 0) return;
    this.phase = 'EFFECT_WAIT';
    this.phaseTimer = 0.7;
    this.emitHud();
  }

  private applySplashDamage(
    ex: number,
    ey: number,
    radius: number,
    maxSplashDmg: number,
    owner: 'P1' | 'P2'
  ): void {
    const shooter = owner === 'P1' ? this.p1 : this.p2;
    for (const f of [this.p1, this.p2]) {
      const dist = Math.hypot(ex - f.x, ey - (f.y - 50));
      if (dist <= radius + 24) {
        if (!this.shotLandedHitThisTurn && f.id !== owner) {
          shooter.combo += 1;
          this.shotLandedHitThisTurn = true;
        }
        const comboMult = f.id !== owner && shooter.combo >= 2 ? 1 + Math.min(3, shooter.combo - 1) * 0.15 : 1;
        const falloff = Math.max(0.3, 1 - dist / (radius + 30));
        const dmg = Math.round(maxSplashDmg * falloff * comboMult);
        f.hp = Math.max(0, f.hp - dmg);
        f.hitFlash = 1;
        if (owner === 'P1' && f.id === 'P2') {
          this.stats.p1DamageDealt += dmg;
          this.stats.p1ShotsHit += 1;
        } else if (owner === 'P2' && f.id === 'P1') {
          this.stats.p2DamageDealt += dmg;
          this.stats.p2ShotsHit += 1;
        }
        this.spawnFloatingText(f.x, f.y - 108, `BLAST -${dmg}`, '#fb923c', 1.15);
        if (f.hp <= 0) {
          const dir = f.x >= ex ? 1 : -1;
          this.triggerFinisher(f, dir * 320, -280);
        } else {
          this.applyHitReaction(f, ex, dmg, false, radius);
        }
      }
    }
  }

  private triggerFinisher(loser: FighterState, impulseX: number, impulseY: number): void {
    loser.ragdoll = createRagdollFromCharacter(loser.x, loser.y, impulseX, impulseY);
    const meshes = buildRagdoll3DParts(loser.charId);
    meshes.forEach((m) => this.scene.add(m));
    if (loser.id === 'P1') {
      this.p1Rig.root.visible = false;
      this.p1RagdollMeshes = meshes;
    } else {
      this.p2Rig.root.visible = false;
      this.p2RagdollMeshes = meshes;
    }

    this.finisherWinner = loser.id === 'P1' ? 'P2' : 'P1';
    this.finisherTarget = { x: loser.x, y: loser.y };
    this.phase = 'FINISHER_SLOWMO';
    this.slowMoDuration = 3.6;
    this.slowMoTimer = 3.6;
    this.bannerText = 'DRAGON EXECUTION!';
    this.bannerTimer = 3.6;
    this.spawn4DWarpBurst(loser.x, loser.y - 45, '#f97316', '#e879f9', 3.4);
    gameAudio.playFinisherSlowMo();
    this.emitHud();
  }

  private advanceTurn(): void {
    const prevShooter = this.turn === 'P1' ? this.p1 : this.p2;
    if (!this.shotLandedHitThisTurn) {
      prevShooter.combo = 0;
    }

    const nextTurn = this.turn === 'P1' ? 'P2' : 'P1';
    if (nextTurn === 'P1') {
      this.round += 1;
      if (this.config.mode === 'ONLINE_MABAR' && this.pendingServerWind !== null) {
        this.wind = this.pendingServerWind;
        this.pendingServerWind = null;
      } else {
        this.wind = this.rollWind();
      }
    }
    this.turn = nextTurn;
    const active = this.turn === 'P1' ? this.p1 : this.p2;
    active.stepsLeft = 2;

    if (active.dot && active.dot.turns > 0) {
      const dmg = active.dot.damage;
      const isPoison = active.dot.type === 'poison';
      active.hp = Math.max(0, active.hp - dmg);
      active.hitFlash = 0.8;
      active.dot.turns -= 1;
      if (active.dot.turns <= 0) active.dot = null;
      this.spawnFloatingText(
        active.x,
        active.y - 115,
        `${isPoison ? 'POISON' : 'BURN'} -${dmg}`,
        isPoison ? '#34d399' : '#fb923c',
        1.05
      );
      if (active.id === 'P2') this.stats.p1DamageDealt += dmg;
      if (active.hp <= 0) {
        this.triggerFinisher(active, -active.facing * 200, -180);
        return;
      }
      this.applyHitReaction(active, active.x - active.facing * 40, dmg, false, 0);
    }

    if (this.config.mode === 'VS_AI' && this.turn === 'P2') {
      this.planAiTurn();
    } else if (this.config.mode === 'ONLINE_MABAR' && this.turn !== this.config.localSlot) {
      this.phase = 'REMOTE_WAIT';
      this.emitHud();
    } else {
      this.phase = 'AIM';
      if (active.lastShot) {
        this.aimAngleDeg = active.lastShot.angleDeg;
        this.aimPowerPct = active.lastShot.powerPct;
      }
      this.emitHud();
    }
  }

  private updateRagdoll(limbs: RagdollLimb[], dt: number): void {
    for (const limb of limbs) {
      limb.vy += GRAVITY * dt;
      limb.x += limb.vx * dt;
      limb.y += limb.vy * dt;
      limb.angle += limb.angVel * dt;

      if (limb.x < 540 || limb.x > 1660) {
        const gy = this.getGroundYAt(limb.x);
        if (limb.y > gy - 6) {
          limb.y = gy - 6;
          limb.vy = -Math.abs(limb.vy) * 0.35;
          limb.vx *= 0.72;
          limb.angVel *= 0.65;
        }
      } else if (limb.y > 838 && limb.y < 855 && limb.vy > 80) {
        limb.vy *= 0.35;
        limb.vx *= 0.6;
        this.spawnBurst(limb.x, 842, this.mapDef.coreColor, 8, 'ember');
        gameAudio.playMagmaSplash();
      }
    }
  }

  private spawnBurst(x: number, y: number, color: string, count: number, kind: Particle['kind']): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 80 + Math.random() * 280;
      this.particles.push({
        x,
        y,
        z: (Math.random() - 0.5) * 40,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 90,
        vz: (Math.random() - 0.5) * 200,
        size: kind === 'debris' ? 0.28 + Math.random() * 0.25 : 0.14 + Math.random() * 0.18,
        color,
        alpha: 1,
        life: 0.45 + Math.random() * 0.45,
        maxLife: 0.9,
        gravity: kind === 'smoke' ? -40 : 520,
        kind,
        angle: Math.random() * Math.PI,
        angVel: (Math.random() - 0.5) * 12,
      });
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string, scale: number): void {
    this.floatingTexts.push({ x, y, vy: -55, text, color, scale, life: 1.15, maxLife: 1.15 });
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      pt.angle += pt.angVel * dt;
      pt.alpha = Math.max(0, pt.life / pt.maxLife);
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy *= 0.96;
    }
  }

  private triggerElementalImpactFx(
    weaponId: WeaponId,
    x: number,
    y: number,
    blastRadius: number,
    coreColor: string
  ): void {
    if (weaponId === 'tesla_coil' || weaponId === 'lightning_trident') {
      gameAudio.playElectricZap();
      for (let i = 0; i < 4; i++) {
        const pts: { x: number; y: number }[] = [{ x, y }];
        let cx = x;
        let cy = y;
        const angle = (Math.PI * 2 * i) / 4 + (Math.random() - 0.5) * 0.8;
        for (let s = 1; s <= 4; s++) {
          cx += Math.cos(angle) * 24 + (Math.random() - 0.5) * 22;
          cy += Math.sin(angle) * 24 + (Math.random() - 0.5) * 22;
          pts.push({ x: cx, y: cy });
        }
        this.lightningArcs.push({ points: pts, color: '#fef08a', life: 0.32, maxLife: 0.32 });
      }
    } else if (weaponId === 'cryo_cannon' || weaponId === 'frost_lance' || weaponId === 'frost_katana') {
      gameAudio.playIceShatter();
      this.spawnBurst(x, y, '#a5f3fc', 18, 'debris');
      this.spawnShockwave(x, y, Math.max(55, blastRadius), '#22d3ee');
    } else if (weaponId === 'void_orb' || weaponId === 'hellfire_skull' || weaponId === 'chrono_disc') {
      this.spawnShockwave(x, y, Math.max(70, blastRadius * 1.25), '#d946ef');
      this.spawnBurst(x, y, coreColor, 18, 'ember');
      this.spawn4DWarpBurst(x, y, '#a855f7', coreColor, 2.5);
    }
  }

  private spawnClusterBomblets(parent: ProjectileState): void {
    for (const vxOffset of [-180, 0, 180]) {
      this.subBomblets.push({
        owner: parent.owner,
        weaponId: 'plasma_grenade',
        x: parent.x,
        y: parent.y - 10,
        vx: vxOffset + (Math.random() - 0.5) * 70,
        vy: -280 - Math.random() * 140,
        angle: 0,
        bouncesLeft: 0,
        trail: [],
        launchX: parent.launchX,
        active: true,
      });
    }
  }

  private updateSubBomblets(dt: number): void {
    for (let i = this.subBomblets.length - 1; i >= 0; i--) {
      const b = this.subBomblets[i];
      if (!b.active) {
        this.subBomblets.splice(i, 1);
        continue;
      }
      b.vy += GRAVITY * this.mapDef.gravityScale * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += 9 * dt;
      const gy = this.getGroundYAt(b.x);
      const target = b.owner === 'P1' ? this.p2 : this.p1;
      const hitTarget = this.checkFighterHit(b.x, b.y, target);
      if (hitTarget || b.y >= gy || b.y > WORLD_HEIGHT + 40) {
        b.active = false;
        if (b.y <= WORLD_HEIGHT) {
          const ex = b.x;
          const ey = hitTarget ? b.y : gy;
          gameAudio.playExplosion();
          this.spawnBurst(ex, ey, '#fb923c', 14, 'spark');
          this.spawnShockwave(ex, ey, 65, '#f97316');
          this.applySplashDamage(ex, ey, 65, 16, b.owner);
        }
        this.subBomblets.splice(i, 1);
      }
    }
  }

  private spawnFireball(x: number, y: number, maxRadius: number, color: string): void {
    this.fireballs.push({
      x,
      y,
      radius: 10,
      maxRadius: Math.max(28, maxRadius),
      color,
      life: 0.34,
      maxLife: 0.34,
    });
    this.impactLight.position.set(to3DX(x), to3DY(y) + 0.5, 1.5);
    this.impactLight.color.set(color);
    this.impactLightTimer = 0.28;
  }

  private updateFireballs(dt: number): void {
    for (let i = this.fireballs.length - 1; i >= 0; i--) {
      const fb = this.fireballs[i];
      fb.life -= dt;
      if (fb.life <= 0) {
        this.fireballs.splice(i, 1);
        continue;
      }
      const p = 1 - fb.life / fb.maxLife;
      fb.radius = 8 + (fb.maxRadius - 8) * (1 - Math.pow(1 - p, 2.5));
    }
  }

  private addScorchDecal(x: number, y: number, radiusPx: number): void {
    const r3 = THREE.MathUtils.clamp(radiusPx * S, 0.75, 2.4);
    const decal = new THREE.Mesh(
      new THREE.CircleGeometry(r3, 18),
      new THREE.MeshBasicMaterial({
        color: '#090707',
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      })
    );
    decal.rotation.x = -Math.PI / 2;
    decal.position.set(to3DX(x), to3DY(y) + 0.03, 0);
    this.scene.add(decal);
    this.scorchDecals.push(decal);
    if (this.scorchDecals.length > 10) {
      const old = this.scorchDecals.shift()!;
      this.scene.remove(old);
      disposeObjectHierarchy(old);
    }
  }

  private spawnShockwave(x: number, y: number, maxRadius: number, color: string): void {
    this.shockwaves.push({ x, y, radius: 10, maxRadius, color, life: 0.36, maxLife: 0.36 });
  }

  private updateShockwaves(dt: number): void {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      const p = 1 - sw.life / sw.maxLife;
      sw.radius = 10 + (sw.maxRadius - 10) * (1 - Math.pow(1 - p, 2));
    }
  }

  private updateLightningArcs(dt: number): void {
    for (let i = this.lightningArcs.length - 1; i >= 0; i--) {
      this.lightningArcs[i].life -= dt;
      if (this.lightningArcs[i].life <= 0) this.lightningArcs.splice(i, 1);
    }
  }

  private dispatchMatchSummary(): void {
    if (this.summaryDispatched) return;
    this.summaryDispatched = true;
    const winner: 'P1' | 'P2' = this.p2.hp <= 0 ? 'P1' : 'P2';
    const mySlot = this.config.mode === 'ONLINE_MABAR' ? (this.config.localSlot ?? 'P1') : 'P1';
    const isWin = winner === mySlot;
    const myHeadshots = mySlot === 'P2' ? this.stats.p2Headshots : this.stats.p1Headshots;
    const earnedGold = (isWin ? 140 : 45) + myHeadshots * 25 + this.stats.destructiblesBroken * 15;
    const earnedGems = isWin ? 4 + (myHeadshots > 0 ? 2 : 0) : 1;

    this.onMatchComplete({
      winner,
      p1CharacterId: this.p1.charId,
      p2CharacterId: this.p2.charId,
      roundsPlayed: this.round,
      p1DamageDealt: this.stats.p1DamageDealt,
      p2DamageDealt: this.stats.p2DamageDealt,
      p1Headshots: this.stats.p1Headshots,
      p2Headshots: this.stats.p2Headshots,
      p1ShotsHit: this.stats.p1ShotsHit,
      p1ShotsFired: this.stats.p1ShotsFired,
      destructiblesBroken: this.stats.destructiblesBroken,
      maxDistanceMeters: this.stats.maxDistanceMeters,
      p2MaxDistanceMeters: this.stats.p2MaxDistanceMeters,
      earnedGold,
      earnedGems,
    });
  }

  private emitHud(): void {
    this.onHudUpdate({
      turn: this.turn,
      phase: this.phase,
      round: this.round,
      wind: this.wind,
      mapId: this.mapDef.id,
      p1Hp: this.p1.hp,
      p1MaxHp: this.p1.maxHp,
      p1WeaponId: this.p1.weaponId,
      p1Combo: this.p1.combo,
      p1StepsLeft: this.p1.stepsLeft,
      p1LastShot: this.p1.lastShot,
      p1DotTurns: this.p1.dot ? { type: this.p1.dot.type, turns: this.p1.dot.turns } : null,
      p2Hp: this.p2.hp,
      p2MaxHp: this.p2.maxHp,
      p2WeaponId: this.p2.weaponId,
      p2Combo: this.p2.combo,
      p2StepsLeft: this.p2.stepsLeft,
      p2LastShot: this.p2.lastShot,
      p2DotTurns: this.p2.dot ? { type: this.p2.dot.type, turns: this.p2.dot.turns } : null,
      aimPreview: {
        angleDeg: Math.round(this.aimAngleDeg),
        powerPct: Math.round(this.aimPowerPct),
        active: this.canLocalControl(),
      },
      isPaused: this.isPaused,
      bannerText: this.bannerText,
    });
  }

  private render3D(_dt: number): void {
    // 1. Update Animated GLSL Biome Surface & Background 4D Chrono-Astrolabe
    this.biomeFloor.update(this.worldTime);
    this.arenaTesseract.setOpacity(this.cameraMode === '4D' ? 0.45 : 0.08);
    this.arenaTesseract.update(this.worldTime, 0.75);

    // 2. Sync Suspension Bridge Planks + Curved Catenary Cables & Hangers
    for (const bp of this.bridgePlanks) {
      bp.mesh.position.y = to3DY(this.getGroundYAt(bp.xPx)) - 0.12;
    }

    const cableEndY = 3.4;
    const catenaryAt = (t: number) => {
      const xPx = 540 + t * (1660 - 540);
      const deckY = to3DY(this.getGroundYAt(xPx));
      const archDroop = Math.sin(t * Math.PI) * (2.4 + this.bridgeSway * 0.02);
      const y3 = cableEndY - archDroop;
      return { x3: to3DX(xPx), y3: Math.max(deckY + 0.55, y3) };
    };

    for (let i = 0; i < this.bridgeCableFrontSegments.length; i++) {
      const sf = this.bridgeCableFrontSegments[i];
      const sb = this.bridgeCableBackSegments[i];
      const a = catenaryAt(sf.t0);
      const b = catenaryAt(sf.t1);
      _pA.set(a.x3, a.y3, 1.72);
      _pB.set(b.x3, b.y3, 1.72);
      _diff.subVectors(_pB, _pA);
      const len = _diff.length();

      sf.mesh.position.copy(_pA).addScaledVector(_diff, 0.5);
      sf.mesh.scale.set(1, len, 1);
      sf.mesh.quaternion.setFromUnitVectors(_upAxis, _diff.normalize());

      sb.mesh.position.set(sf.mesh.position.x, sf.mesh.position.y, -1.72);
      sb.mesh.scale.copy(sf.mesh.scale);
      sb.mesh.quaternion.copy(sf.mesh.quaternion);
    }

    for (const h of this.bridgeHangers) {
      const t = (h.xPx - 540) / (1660 - 540);
      const top = catenaryAt(t);
      const deckY = to3DY(this.getGroundYAt(h.xPx));
      const height = Math.max(0.1, top.y3 - deckY);
      h.mesh.position.set(top.x3, deckY + height * 0.5, h.z);
      h.mesh.scale.set(1, height, 1);
    }

    // Impact Flash PointLight decay
    this.impactLight.intensity = this.impactLightTimer > 0 ? (this.impactLightTimer / 0.28) * 32 : 0;

    // 3. Sync Destructible Props (bridge sag + hit flash)
    for (const prop of this.destructibles) {
      const grp = this.propMeshes.get(prop.id);
      if (grp) {
        grp.position.y = to3DY(prop.y);
        const s = 1 + prop.hitFlash * 0.08;
        grp.scale.set(s, s, s);
      }
    }

    // 4. Sync P1 & P2 3D Rigs or Ragdolls
    const syncFighter = (f: FighterState, rig: Fighter3DRig, ragdollMeshes: THREE.Mesh[] | null) => {
      if (f.ragdoll && ragdollMeshes) {
        for (let i = 0; i < Math.min(f.ragdoll.length, ragdollMeshes.length); i++) {
          const limb = f.ragdoll[i];
          ragdollMeshes[i].position.set(to3DX(limb.x), to3DY(limb.y), 0);
          ragdollMeshes[i].rotation.set(limb.angle * 0.4, limb.angle * 0.6, -limb.angle);
        }
      } else {
        rig.root.position.set(to3DX(f.x), to3DY(f.y + f.airY), 0);
        const isCurrent = this.turn === f.id;
        const pulling =
          isCurrent &&
          ((this.phase === 'AIM' && this.isDragging) ||
            this.phase === 'AI_THINKING' ||
            (this.phase === 'REMOTE_WAIT' && this.remotePulling));
        const hurtProgress =
          f.hurtTimer > 0 && f.hurtDuration > 0
            ? 1 - f.hurtTimer / f.hurtDuration
            : 1;
        const walkCycle =
          f.walkTimer > 0 && f.walkDuration > 0
            ? 1 - f.walkTimer / f.walkDuration
            : 0;
        const isChargingThrow =
          this.phase === 'THROW_WINDUP' && this.pendingThrow?.shooterId === f.id;
        const throwWindup = isChargingThrow
          ? Math.min(1, this.throwWindupTimer / this.throwWindupDuration)
          : 0;
        const hideHeldWeapon =
          this.phase === 'PROJECTILE' &&
          this.projectile?.active &&
          this.projectile.owner === f.id;
        animateFighter3DRig(rig, {
          time: this.worldTime,
          facing: f.facing,
          aimAngleRad: (this.aimAngleDeg * Math.PI) / 180,
          aimPull: pulling ? (this.phase === 'AI_THINKING' ? 0.75 : this.aimPowerPct / 100) : 0,
          throwWindup,
          throwChargeColor: WEAPONS[f.weaponId].coreColor,
          throwSwing: f.throwSwing,
          hideHeldWeapon: !!hideHeldWeapon,
          hitFlash: f.hitFlash,
          flourishTimer: 0,
          windSpeed: this.wind,
          isKiller: this.finisherWinner === f.id,
          hurtKind: f.hurtKind,
          hurtProgress,
          walkCycle,
        });
        rig.root.scale.set(f.facing * 1.15, 1.15, 1.15);
      }
    };
    syncFighter(this.p1, this.p1Rig, this.p1RagdollMeshes);
    syncFighter(this.p2, this.p2Rig, this.p2RagdollMeshes);

    // 5. Patrolling Dragon & Finisher Swooping Dragon
    this.dragonBackground.root.position.set(
      to3DX(this.dragonFlyX),
      8.5 + Math.sin(this.worldTime * 1.6) * 0.9,
      -13
    );
    this.dragonBackground.root.rotation.x = Math.sin(this.worldTime * 0.9) * 0.08;
    animateDragon3D(this.dragonBackground, this.worldTime, false);

    if ((this.phase === 'FINISHER_SLOWMO' || this.phase === 'FINISHED') && this.finisherTarget) {
      this.dragonFinisher.root.visible = true;
      const p = Math.min(1, Math.max(0, 1 - this.slowMoTimer / this.slowMoDuration));
      const loser = this.p1.hp <= 0 ? this.p1 : this.p2;
      const focus = loser.ragdoll ? loser.ragdoll[0] : this.finisherTarget;
      const tx = to3DX(focus.x);
      const ty = to3DY(Math.min(635, focus.y + 6));
      const swoopArc = Math.sin(p * Math.PI);
      this.dragonFinisher.root.position.set(
        tx - 8.1 * (1 - p * 0.22),
        ty + 4.1 + (1 - swoopArc) * 2.2,
        -0.85
      );
      this.dragonFinisher.root.rotation.set(0, -0.16, -0.34);

      const rampIn = THREE.MathUtils.smoothstep(p, 0.18, 0.3);
      const rampOut = 1 - THREE.MathUtils.smoothstep(p, 0.82, 0.96);
      const breathIntensity = this.phase === 'FINISHER_SLOWMO' ? rampIn * rampOut : 0;
      _tmpBreathTarget.set(tx, ty + 0.15, 0.1);
      animateDragon3D(this.dragonFinisher, this.worldTime * 2, breathIntensity, _tmpBreathTarget);
    } else {
      this.dragonFinisher.root.visible = false;
    }

    // 6. Active Spinning 3D Projectile Mesh
    if (this.projectile?.active) {
      if (!this.projectileMesh || this.projectileWeaponRendered !== this.projectile.weaponId) {
        if (this.projectileMesh) {
          this.scene.remove(this.projectileMesh);
          disposeObjectHierarchy(this.projectileMesh);
        }
        this.projectileMesh = buildWeapon3DMesh(this.projectile.weaponId);
        this.projectileMesh.scale.setScalar(1.05);
        this.projectileWeaponRendered = this.projectile.weaponId;
        this.scene.add(this.projectileMesh);
      }
      this.projectileMesh.visible = true;
      this.projectileMesh.position.set(to3DX(this.projectile.x), to3DY(this.projectile.y), 0);
      this.projectileMesh.rotation.z = -this.projectile.angle;
      const wDef = WEAPONS[this.projectile.weaponId];
      this.projectileLight.color.set(wDef.coreColor);
      this.projectileLight.intensity = 4.2;
      this.projectileLight.position.copy(this.projectileMesh.position);
    } else {
      if (this.projectileMesh) this.projectileMesh.visible = false;
      this.projectileLight.intensity = 0;
    }

    // Sub-bomblets (cluster bomb)
    while (this.subBombletMeshes.length < this.subBomblets.length) {
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 0),
        new THREE.MeshBasicMaterial({ color: '#fb923c' })
      );
      this.scene.add(m);
      this.subBombletMeshes.push(m);
    }
    for (let i = 0; i < this.subBombletMeshes.length; i++) {
      const b = this.subBomblets[i];
      const m = this.subBombletMeshes[i];
      if (b && b.active) {
        m.visible = true;
        m.position.set(to3DX(b.x), to3DY(b.y), 0);
        m.rotation.set(b.angle, b.angle, 0);
      } else {
        m.visible = false;
      }
    }

    // 7. Instanced 3D Trajectory Preview Dots
    if (this.canLocalControl()) {
      const active = this.turn === 'P1' ? this.p1 : this.p2;
      const weapon = WEAPONS[active.weaponId];
      const rad = (this.aimAngleDeg * Math.PI) / 180;
      const speed = MAX_LAUNCH_SPEED * (this.aimPowerPct / 100) * weapon.speedMultiplier;
      let px = active.x + active.facing * 24;
      let py = active.y - 78;
      let vx = Math.cos(rad) * speed * active.facing;
      let vy = -Math.sin(rad) * speed;
      const simStep = 0.055;
      for (let i = 0; i < 18; i++) {
        vx += this.wind * 42 * weapon.windFactor * simStep;
        vy += GRAVITY * weapon.gravityScale * this.mapDef.gravityScale * simStep;
        px += vx * simStep;
        py += vy * simStep;
        _dummy.position.set(to3DX(px), to3DY(py), 0);
        _dummy.scale.setScalar(Math.max(0.25, 1.0 - i * 0.045));
        _dummy.updateMatrix();
        this.aimDotInstanced.setMatrixAt(i, _dummy.matrix);
      }
      this.aimDotInstanced.count = 18;
      this.aimDotInstanced.instanceMatrix.needsUpdate = true;
    } else {
      this.aimDotInstanced.count = 0;
    }

    // 7b. Instanced Projectile Trail Orbs
    if (this.projectile?.active && this.projectile.trail.length > 0) {
      const trail = this.projectile.trail;
      const wDef = WEAPONS[this.projectile.weaponId];
      const count = Math.min(28, trail.length);
      this.trailInstanced.count = count;
      (this.trailInstanced.material as THREE.MeshBasicMaterial).color.set(wDef.coreColor);
      for (let i = 0; i < count; i++) {
        const idx = trail.length - 1 - i;
        const tr = trail[idx];
        const ageScale = Math.max(0.12, (1 - i / count) * tr.alpha);
        _dummy.position.set(to3DX(tr.x), to3DY(tr.y), 0);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(ageScale);
        _dummy.updateMatrix();
        this.trailInstanced.setMatrixAt(i, _dummy.matrix);
      }
      this.trailInstanced.instanceMatrix.needsUpdate = true;
    } else {
      this.trailInstanced.count = 0;
    }

    // 8. Instanced 3D Combat Particles
    const ptCount = Math.min(240, this.particles.length);
    this.particleInstanced.count = ptCount;
    for (let i = 0; i < ptCount; i++) {
      const pt = this.particles[i];
      _dummy.position.set(to3DX(pt.x), to3DY(pt.y), pt.z * S);
      _dummy.rotation.set(pt.angle, pt.angle * 0.7, 0);
      _dummy.scale.setScalar(pt.size * Math.max(0.2, pt.alpha));
      _dummy.updateMatrix();
      this.particleInstanced.setMatrixAt(i, _dummy.matrix);
      _tmpColor.set(pt.color);
      this.particleInstanced.setColorAt(i, _tmpColor);
    }
    if (ptCount > 0) {
      this.particleInstanced.instanceMatrix.needsUpdate = true;
      if (this.particleInstanced.instanceColor) this.particleInstanced.instanceColor.needsUpdate = true;
    }

    // 9. Instanced Ambient Rising Lava Embers
    for (let i = 0; i < this.ambientEmbers.length; i++) {
      const e = this.ambientEmbers[i];
      _dummy.position.set(to3DX(e.x), to3DY(e.y), e.z);
      _dummy.lookAt(this.camera.position);
      _dummy.scale.setScalar(e.r);
      _dummy.updateMatrix();
      this.emberInstanced.setMatrixAt(i, _dummy.matrix);
    }
    this.emberInstanced.instanceMatrix.needsUpdate = true;

    // 10. Shockwave Rings (Pool)
    while (this.shockwavePool.length < this.shockwaves.length) {
      const swMesh = new THREE.Mesh(
        new THREE.TorusGeometry(1, 0.08, 8, 32),
        new THREE.MeshBasicMaterial({
          color: '#ffffff',
          transparent: true,
          opacity: 0.75,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      this.scene.add(swMesh);
      this.shockwavePool.push(swMesh);
    }
    for (let i = 0; i < this.shockwavePool.length; i++) {
      const sw = this.shockwaves[i];
      const swMesh = this.shockwavePool[i];
      if (sw) {
        swMesh.visible = true;
        swMesh.position.set(to3DX(sw.x), to3DY(sw.y), 0);
        swMesh.scale.setScalar(Math.max(0.1, sw.radius * S));
        const mat = swMesh.material as THREE.MeshBasicMaterial;
        mat.color.set(sw.color);
        mat.opacity = Math.max(0, (sw.life / sw.maxLife) * 0.75);
      } else {
        swMesh.visible = false;
      }
    }

    // 10b. Volumetric Explosion Fireballs (Dual-Layer Pool)
    while (this.fireballPool.length < this.fireballs.length) {
      const outer = new THREE.Mesh(
        new THREE.SphereGeometry(1, 16, 12),
        new THREE.MeshBasicMaterial({
          color: '#f97316',
          transparent: true,
          opacity: 0.65,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const inner = new THREE.Mesh(
        new THREE.SphereGeometry(0.62, 12, 10),
        new THREE.MeshBasicMaterial({
          color: '#fef9c3',
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      this.scene.add(outer, inner);
      this.fireballPool.push(outer);
      this.fireballCorePool.push(inner);
    }
    for (let i = 0; i < this.fireballPool.length; i++) {
      const fb = this.fireballs[i];
      const outer = this.fireballPool[i];
      const inner = this.fireballCorePool[i];
      if (fb) {
        const ratio = Math.max(0, fb.life / fb.maxLife);
        outer.visible = true;
        inner.visible = true;
        outer.position.set(to3DX(fb.x), to3DY(fb.y) + 0.15, 0.1);
        inner.position.copy(outer.position);
        outer.scale.setScalar(Math.max(0.1, fb.radius * S));
        inner.scale.setScalar(Math.max(0.06, fb.radius * S * ratio));
        const oMat = outer.material as THREE.MeshBasicMaterial;
        oMat.color.set(fb.color);
        oMat.opacity = ratio * 0.72;
        (inner.material as THREE.MeshBasicMaterial).opacity = ratio * 0.95;
      } else {
        outer.visible = false;
        inner.visible = false;
      }
    }

    // 11. Render 3D Scene (Bloom Composer on GPU, crisp direct pass on Software GL)
    if (this.composer) {
      this.composer.render();
    } else {
      this.rendererBundle.renderer.render(this.scene, this.camera);
    }

    // 12. Render Projected 2D Screen Overlay (Floating Damage Text, Drag Slingshot, Lightning Arcs)
    this.renderOverlay();
  }

  private renderOverlay(): void {
    const ctx = this.overlayCtx;
    const { width: w, height: h } = getStageDimensions(this.mountEl);
    ctx.clearRect(0, 0, w, h);

    // Lightning bolts projected into screen coords
    for (const arc of this.lightningArcs) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, arc.life / arc.maxLife);
      ctx.strokeStyle = arc.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < arc.points.length; i++) {
        _tmpVec.set(to3DX(arc.points[i].x), to3DY(arc.points[i].y), 0).project(this.camera);
        const sx = (_tmpVec.x * 0.5 + 0.5) * w;
        const sy = (-_tmpVec.y * 0.5 + 0.5) * h;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Drag slingshot gauge when actively dragging aim
    if (this.isDragging && this.canLocalControl()) {
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(this.dragStart.x, this.dragStart.y, 18, 0, Math.PI * 2);
      ctx.moveTo(this.dragStart.x, this.dragStart.y);
      ctx.lineTo(this.dragCurrent.x, this.dragCurrent.y);
      ctx.stroke();
      ctx.restore();
    }

    // Floating Damage / Critical Text projected cleanly from 3D world position
    for (const ft of this.floatingTexts) {
      _tmpVec.set(to3DX(ft.x), to3DY(ft.y), 0).project(this.camera);
      if (_tmpVec.z > 1) continue;
      const sx = (_tmpVec.x * 0.5 + 0.5) * w;
      const sy = (-_tmpVec.y * 0.5 + 0.5) * h;
      ctx.save();
      ctx.globalAlpha = Math.min(1, ft.life / 0.35);
      ctx.font = `800 ${Math.round(20 * ft.scale)}px "Cinzel", serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.88)';
      ctx.strokeText(ft.text, sx, sy);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, sx, sy);
      ctx.restore();
    }
  }
}
