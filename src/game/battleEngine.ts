import { gameAudio } from './audio';
import { ARENA_BG_URL, CHARACTERS, WEAPONS } from './catalog';
import {
  createRagdollFromCharacter,
  drawCharacterRig,
  drawRagdollLimbs,
  drawRealisticFlyingDragon,
  drawSwoopingDragonFinisher,
  drawWeaponSprite,
  RagdollLimb,
} from './characterRenderer';
import {
  AiDifficulty,
  BattleHudSnapshot,
  BattleMode,
  BattleSummary,
  CharacterId,
  WeaponId,
} from './types';

interface FighterState {
  id: 'P1' | 'P2';
  charId: CharacterId;
  x: number;
  y: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  weaponId: WeaponId;
  hitFlash: number;
  throwSwing: number;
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
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  kind: 'spark' | 'smoke' | 'debris' | 'ember';
  angle?: number;
  angVel?: number;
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

interface LightningArc {
  points: { x: number; y: number }[];
  color: string;
  life: number;
  maxLife: number;
}

interface ScorchMark {
  x: number;
  y: number;
  radius: number;
}

export interface BattleConfig {
  mode: BattleMode;
  aiDifficulty: AiDifficulty;
  p1CharId: CharacterId;
  p1WeaponId: WeaponId;
  p2CharId: CharacterId;
  p2WeaponId: WeaponId;
  localSlot?: 'P1' | 'P2';
  initialWind?: number;
  onLocalFire?: (angleDeg: number, powerPct: number, weaponId: WeaponId) => void;
  onLocalSwitchWeapon?: (weaponId: WeaponId) => void;
  onLocalAimSync?: (angleDeg: number, powerPct: number, pulling: boolean) => void;
}

const WORLD_WIDTH = 2200;
const WORLD_HEIGHT = 960;
const GRAVITY = 780;
const MAX_LAUNCH_SPEED = 1320;
const METERS_PER_PX = 1 / 34;

export class BattleEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private config: BattleConfig;
  private onHudUpdate: (hud: BattleHudSnapshot) => void;
  private onMatchComplete: (summary: BattleSummary) => void;

  private bgImage: HTMLImageElement | null = null;
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private worldTime = 0;
  private isPaused = false;
  private destroyed = false;

  // Turn & Simulation State
  private turn: 'P1' | 'P2' = 'P1';
  private phase: BattleHudSnapshot['phase'] = 'AIM';
  private round = 1;
  private wind = 1.8; // m/s
  private phaseTimer = 0;
  private hitstopTimer = 0;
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
  private scorchMarks: ScorchMark[] = [];
  private ambientEmbers: { x: number; y: number; vx: number; vy: number; r: number; a: number }[] = [];
  private dragonFlyX = -200;
  private bridgeSway = 0;
  private bridgeSwayVel = 0;

  // Camera State
  private camX = 320;
  private camY = 470;
  private camZoom = 1.0;
  private targetCamX = 320;
  private targetCamY = 470;
  private targetCamZoom = 1.0;
  private shakeIntensity = 0;

  // Aiming State (Mouse drag + Keyboard)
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

  // Match Telemetry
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
    canvas: HTMLCanvasElement,
    config: BattleConfig,
    onHudUpdate: (hud: BattleHudSnapshot) => void,
    onMatchComplete: (summary: BattleSummary) => void
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D battle canvas');
    }
    this.ctx = context;
    this.config = config;
    this.onHudUpdate = onHudUpdate;
    this.onMatchComplete = onMatchComplete;

    const img = new Image();
    img.src = ARENA_BG_URL;
    img.onload = () => {
      this.bgImage = img;
    };

    this.initMatch();
    this.bindEvents();
  }

  private initMatch(): void {
    const p1Def = CHARACTERS[this.config.p1CharId];
    const p2Def = CHARACTERS[this.config.p2CharId];

    this.p1 = {
      id: 'P1',
      charId: this.config.p1CharId,
      x: 295,
      y: this.getGroundYAt(295),
      facing: 1,
      hp: p1Def.maxHp,
      maxHp: p1Def.maxHp,
      weaponId: this.config.p1WeaponId,
      hitFlash: 0,
      throwSwing: 0,
      dot: null,
      lastShot: null,
      ragdoll: null,
    };

    this.p2 = {
      id: 'P2',
      charId: this.config.p2CharId,
      x: 1905,
      y: this.getGroundYAt(1905),
      facing: -1,
      hp: p2Def.maxHp,
      maxHp: p2Def.maxHp,
      weaponId: this.config.p2WeaponId,
      hitFlash: 0,
      throwSwing: 0,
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

    this.ambientEmbers = Array.from({ length: 45 }, () => ({
      x: Math.random() * WORLD_WIDTH,
      y: 200 + Math.random() * 680,
      vx: (Math.random() - 0.5) * 28,
      vy: -25 - Math.random() * 45,
      r: 1.5 + Math.random() * 2.8,
      a: 0.35 + Math.random() * 0.55,
    }));

    this.turn = 'P1';
    this.phase =
      this.config.mode === 'ONLINE_MABAR' && this.config.localSlot === 'P2'
        ? 'REMOTE_WAIT'
        : 'AIM';
    this.round = 1;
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
    const raw = Math.random() * 14 - 7;
    return Math.round(raw * 10) / 10;
  }

  public start(): void {
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      if (this.destroyed) return;
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const clampedDt = Math.min(Math.max(rawDt, 0), 0.05);
      this.update(clampedDt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public dispose(): void {
    this.destroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
    }
    this.unbindEvents();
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
    gameAudio.playBladeClink();
    if (this.config.mode === 'ONLINE_MABAR') {
      this.config.onLocalSwitchWeapon?.(weaponId);
    }
    this.emitHud();
  }

  public applyRemoteWeaponSwitch(slot: 'P1' | 'P2', weaponId: WeaponId): void {
    const fighter = slot === 'P1' ? this.p1 : this.p2;
    fighter.weaponId = weaponId;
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
    this.pendingServerWind = nextWind;
    this.remotePulling = false;
    this.fireProjectile(owner, angleDeg, powerPct, true);
  }

  public setPendingServerWind(wind: number): void {
    this.pendingServerWind = wind;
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

  private handlePointerDown = (e: PointerEvent) => {
    if (this.isPaused || !this.canLocalControl()) return;
    const rect = this.canvas.getBoundingClientRect();
    this.isDragging = true;
    this.dragStart = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    this.dragCurrent = { ...this.dragStart };
    this.canvas.setPointerCapture(e.pointerId);
    gameAudio.playBladeClink();
    this.emitHud();
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.isDragging) return;
    const rect = this.canvas.getBoundingClientRect();
    this.dragCurrent = { x: e.clientX - rect.left, y: e.clientY - rect.top };

    const active = this.turn === 'P1' ? this.p1 : this.p2;
    const dx = this.dragStart.x - this.dragCurrent.x;
    const dy = this.dragStart.y - this.dragCurrent.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 8) {
      const maxDragDist = Math.max(92, Math.min(165, rect.height * 0.36));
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
    if (!this.isDragging) return;
    this.isDragging = false;
    if (this.canvas.hasPointerCapture(e.pointerId)) {
      this.canvas.releasePointerCapture(e.pointerId);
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
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keysHeld.delete(e.code);
  };

  private handleBlur = () => {
    this.keysHeld.clear();
    this.isDragging = false;
  };

  private bindEvents(): void {
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointercancel', this.handlePointerUp);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  private unbindEvents(): void {
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointercancel', this.handlePointerUp);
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

    const rad = (angleDeg * Math.PI) / 180;
    const speed = MAX_LAUNCH_SPEED * (powerPct / 100) * weapon.speedMultiplier;

    const launchX = shooter.x + shooter.facing * 24;
    const launchY = shooter.y - 78;

    this.projectile = {
      owner: shooterId,
      weaponId: shooter.weaponId,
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
    if (shooterId === 'P1') {
      this.stats.p1ShotsFired += 1;
    } else {
      this.stats.p2ShotsFired += 1;
    }

    this.phase = 'PROJECTILE';
    gameAudio.playThrowWhoosh(weapon.category, powerPct);
    this.emitHud();
  }

  private planAiTurn(): void {
    const weapon = WEAPONS[this.p2.weaponId];
    const dx = Math.abs(this.p2.x - this.p1.x);
    const desiredAngle = 28 + Math.random() * 24;
    const rad = (desiredAngle * Math.PI) / 180;
    const effG = GRAVITY * weapon.gravityScale;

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
    const angleNoise = (Math.random() - 0.5) * spread;
    const powerNoise = (Math.random() - 0.5) * spread * 1.1;

    this.aiTargetAngle = Math.max(12, Math.min(72, desiredAngle + angleNoise));
    this.aiTargetPower = Math.max(32, Math.min(98, idealPower + powerNoise));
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

    if (this.phase === 'FINISHER_SLOWMO') {
      this.slowMoTimer -= rawDt;
      this.timeScale = 0.22;
      if (this.slowMoTimer <= 0) {
        this.phase = 'FINISHED';
        this.timeScale = 1;
        this.dispatchMatchSummary();
        this.emitHud();
      }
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

    if (
      this.phase === 'FINISHER_SLOWMO' &&
      this.finisherTarget
    ) {
      // Spawn ongoing Dragonfire embers on the burning defeated fighter
      if (Math.random() < 0.7) {
        const focus = this.p1.hp <= 0 ? this.p1.ragdoll?.[0] : this.p2.ragdoll?.[0];
        const fx = focus ? focus.x : this.finisherTarget.x;
        const fy = focus ? focus.y : this.finisherTarget.y - 30;
        this.particles.push({
          x: fx + (Math.random() - 0.5) * 44,
          y: fy + (Math.random() - 0.5) * 30,
          vx: (Math.random() - 0.5) * 90,
          vy: -80 - Math.random() * 140,
          size: 4 + Math.random() * 6,
          color: Math.random() > 0.4 ? '#f97316' : '#fef08a',
          alpha: 1,
          life: 0.55,
          maxLife: 0.55,
          gravity: -120,
          kind: 'ember',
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
      f.throwSwing = Math.max(0, f.throwSwing - dt * 2.8);
      if (f.ragdoll) {
        this.updateRagdoll(f.ragdoll, dt);
      }
    }

    for (const prop of this.destructibles) {
      prop.hitFlash = Math.max(0, prop.hitFlash - rawDt * 5);
    }

    if (this.phase === 'PROJECTILE' && this.projectile?.active) {
      this.updateProjectile(dt);
    }
    this.updateSubBomblets(dt);

    if (this.phase === 'EFFECT_WAIT') {
      this.phaseTimer -= rawDt;
      if (this.phaseTimer <= 0 && this.subBomblets.length === 0) {
        this.advanceTurn();
      }
    }

    // Spring-damper physics for suspension bridge sway
    const springAccel = -this.bridgeSway * 52 - this.bridgeSwayVel * 5.2;
    this.bridgeSwayVel += springAccel * dt;
    this.bridgeSway += this.bridgeSwayVel * dt;

    // Keep bridge props/crate anchored cleanly to bridge sway
    for (const prop of this.destructibles) {
      prop.y = this.getGroundYAt(prop.x);
    }

    this.updateParticles(dt);
    this.updateShockwaves(dt);
    this.updateLightningArcs(dt);
    this.updateFloatingTexts(dt);

    this.dragonFlyX += dt * 48;
    if (this.dragonFlyX > WORLD_WIDTH + 300) {
      this.dragonFlyX = -260;
    }

    for (const e of this.ambientEmbers) {
      e.x += (e.vx + this.wind * 7) * dt;
      e.y += e.vy * dt;
      if (e.y < 80) {
        e.y = 820;
        e.x = Math.random() * WORLD_WIDTH;
      }
      if (e.x < 0) e.x = WORLD_WIDTH;
      if (e.x > WORLD_WIDTH) e.x = 0;
    }

    this.updateCamera(rawDt);
  }

  private updateCamera(dt: number): void {
    if (this.phase === 'FINISHER_SLOWMO' || this.phase === 'FINISHED') {
      const loser = this.p1.hp <= 0 ? this.p1 : this.p2;
      const focus = loser.ragdoll ? loser.ragdoll[0] : loser;
      this.targetCamX = focus.x - 40;
      this.targetCamY = Math.min(520, focus.y - 100);
      this.targetCamZoom = 1.25;
    } else if (this.phase === 'PROJECTILE' && this.projectile) {
      this.targetCamX = this.projectile.x + this.projectile.vx * 0.14;
      this.targetCamY = Math.min(540, Math.max(250, this.projectile.y));
      this.targetCamZoom = 0.94;
    } else {
      const active = this.turn === 'P1' ? this.p1 : this.p2;
      this.targetCamX = active.x + active.facing * 260;
      this.targetCamY = 465;
      this.targetCamZoom = 1.05;
    }

    const lerp = 1 - Math.exp(-5.5 * dt);
    this.camX += (this.targetCamX - this.camX) * lerp;
    this.camY += (this.targetCamY - this.camY) * lerp;
    this.camZoom += (this.targetCamZoom - this.camZoom) * lerp;
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 26);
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
      p.vy += GRAVITY * weapon.gravityScale * stepDt;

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
        this.spawnFloatingText(
          Math.max(120, Math.min(WORLD_WIDTH - 120, p.x)),
          620,
          'MISS',
          '#94a3b8',
          1.0
        );
        return;
      }

      // Magma chasm plunge detection (between basalt cliffs)
      if (p.x >= 542 && p.x <= 1658 && p.y >= 842) {
        p.active = false;
        gameAudio.playMagmaSplash();
        this.spawnBurst(p.x, 842, '#f97316', 22, 'ember');
        this.spawnBurst(p.x, 842, '#fef08a', 10, 'spark');
        this.spawnShockwave(p.x, 842, 65, '#fb923c');
        this.phase = 'EFFECT_WAIT';
        this.phaseTimer = 0.55;
        this.spawnFloatingText(p.x, 790, 'LAVA SPLASH', '#fb923c', 0.95);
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

    if (p.weaponId === 'dragon_fireball' || p.weaponId === 'mini_rocket') {
      this.particles.push({
        x: p.x,
        y: p.y,
        vx: (Math.random() - 0.5) * 40,
        vy: -20 - Math.random() * 40,
        size: 3 + Math.random() * 4,
        color: p.weaponId === 'dragon_fireball' ? '#fb923c' : '#cbd5e1',
        alpha: 0.85,
        life: 0.35,
        maxLife: 0.35,
        gravity: -30,
        kind: p.weaponId === 'dragon_fireball' ? 'ember' : 'smoke',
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

  private resolveImpactOnFighter(
    p: ProjectileState,
    target: FighterState,
    zone: 'HEAD' | 'TORSO' | 'LEGS'
  ): void {
    p.active = false;
    const shooter = p.owner === 'P1' ? this.p1 : this.p2;
    const shooterDef = CHARACTERS[shooter.charId];
    const weapon = WEAPONS[p.weaponId];

    const isHeadshot = zone === 'HEAD';
    let zoneMult = isHeadshot ? shooterDef.critMultiplier : zone === 'TORSO' ? 1.0 : 0.82;
    if (shooter.charId === 'ignis' && weapon.category === 'Mystical') {
      zoneMult *= 1.2;
    }

    const totalDamage = Math.round(weapon.damage * zoneMult);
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
    this.shakeIntensity = weapon.blastRadius > 0 ? 18 : isHeadshot ? 13 : 8;

    this.triggerElementalImpactFx(p.weaponId, p.x, p.y, weapon.blastRadius, weapon.coreColor);

    if (weapon.blastRadius > 0) {
      gameAudio.playExplosion();
      this.spawnBurst(p.x, p.y, weapon.coreColor, 28, 'spark');
      this.spawnBurst(p.x, p.y, '#475569', 12, 'smoke');
      this.spawnShockwave(p.x, p.y, weapon.blastRadius * 1.15, weapon.coreColor);
      if (p.weaponId === 'cluster_bomb') {
        this.spawnClusterBomblets(p);
      }
    } else {
      gameAudio.playBodyHit(isHeadshot);
      this.spawnBurst(p.x, p.y, isHeadshot ? '#fbbf24' : '#ef4444', 18, 'spark');
      this.stuckWeapons.push({ weaponId: p.weaponId, x: p.x, y: p.y, angle: p.angle });
    }

    this.spawnFloatingText(
      target.x,
      target.y - 115,
      isHeadshot ? `HEADSHOT -${totalDamage}!` : `-${totalDamage}`,
      isHeadshot ? '#fbbf24' : '#f87171',
      isHeadshot ? 1.35 : 1.05
    );

    if (target.hp <= 0) {
      this.triggerFinisher(target, p.vx * 0.45 + target.facing * -220, -240);
    } else {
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
      this.applySplashDamage(p.x, p.y, weapon.blastRadius, weapon.damage * 0.7, p.owner);
      gameAudio.playExplosion();
    }

    if (prop.hp <= 0) {
      this.destructibles.splice(propIdx, 1);
      this.stats.destructiblesBroken += 1;
      gameAudio.playStoneImpact(true);
      this.shakeIntensity = 14;
      this.spawnBurst(
        prop.x,
        prop.y - prop.height * 0.5,
        prop.kind === 'pillar' ? '#64748b' : '#92400e',
        24,
        'debris'
      );
      this.spawnFloatingText(prop.x, prop.y - prop.height - 10, 'SHATTERED!', '#fbbf24', 1.1);
    } else {
      gameAudio.playStoneImpact(false);
      this.shakeIntensity = 7;
      this.spawnBurst(p.x, p.y, '#cbd5e1', 12, 'debris');
      if (weapon.blastRadius === 0) {
        this.stuckWeapons.push({ weaponId: p.weaponId, x: p.x, y: p.y, angle: p.angle });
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
      this.spawnBurst(p.x, groundY, weapon.coreColor, 26, 'spark');
      this.spawnBurst(p.x, groundY, '#64748b', 10, 'smoke');
      this.spawnShockwave(p.x, groundY, weapon.blastRadius * 1.1, weapon.coreColor);
      this.triggerElementalImpactFx(p.weaponId, p.x, groundY, weapon.blastRadius, weapon.coreColor);
      if (p.x < 540 || p.x > 1660) {
        this.scorchMarks.push({ x: p.x, y: groundY, radius: Math.min(48, weapon.blastRadius * 0.42) });
        if (this.scorchMarks.length > 18) this.scorchMarks.shift();
      } else {
        this.bridgeSwayVel += 120;
      }
      if (p.weaponId === 'cluster_bomb') {
        this.spawnClusterBomblets(p);
      }
      this.applySplashDamage(p.x, groundY, weapon.blastRadius, weapon.damage * 0.75, p.owner);
    } else {
      gameAudio.playStoneImpact(false);
      this.shakeIntensity = 5;
      this.spawnBurst(p.x, groundY, '#94a3b8', 10, 'debris');
      this.triggerElementalImpactFx(p.weaponId, p.x, groundY, 0, weapon.coreColor);
      if (p.x >= 540 && p.x <= 1660) {
        this.bridgeSwayVel += 45;
      }
      this.stuckWeapons.push({
        weaponId: p.weaponId,
        x: p.x,
        y: groundY - 4,
        angle: Math.atan2(p.vy, p.vx),
      });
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
    for (const f of [this.p1, this.p2]) {
      const dist = Math.hypot(ex - f.x, ey - (f.y - 50));
      if (dist <= radius + 24) {
        const falloff = Math.max(0.3, 1 - dist / (radius + 30));
        const dmg = Math.round(maxSplashDmg * falloff);
        f.hp = Math.max(0, f.hp - dmg);
        f.hitFlash = 1;
        if (owner === 'P1' && f.id === 'P2') {
          this.stats.p1DamageDealt += dmg;
          this.stats.p1ShotsHit += 1;
        }
        this.spawnFloatingText(f.x, f.y - 108, `BLAST -${dmg}`, '#fb923c', 1.15);
        if (f.hp <= 0) {
          const dir = f.x >= ex ? 1 : -1;
          this.triggerFinisher(f, dir * 320, -280);
        }
      }
    }
  }

  private triggerFinisher(loser: FighterState, impulseX: number, impulseY: number): void {
    loser.ragdoll = createRagdollFromCharacter(loser.x, loser.y, impulseX, impulseY);
    this.finisherWinner = loser.id === 'P1' ? 'P2' : 'P1';
    this.finisherTarget = { x: loser.x, y: loser.y };
    this.phase = 'FINISHER_SLOWMO';
    this.slowMoDuration = 3.6;
    this.slowMoTimer = 3.6;
    this.bannerText = 'DRAGON EXECUTION!';
    this.bannerTimer = 3.6;
    gameAudio.playFinisherSlowMo();
    this.emitHud();
  }

  private advanceTurn(): void {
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
      if (active.id === 'P2') {
        this.stats.p1DamageDealt += dmg;
      }

      if (active.hp <= 0) {
        this.triggerFinisher(active, -active.facing * 200, -180);
        return;
      }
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
        // Ragdoll limb splashes into molten lava river
        limb.vy *= 0.35;
        limb.vx *= 0.6;
        this.spawnBurst(limb.x, 842, '#f97316', 8, 'ember');
        gameAudio.playMagmaSplash();
      }
    }
  }

  private spawnBurst(
    x: number,
    y: number,
    color: string,
    count: number,
    kind: Particle['kind']
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 80 + Math.random() * 280;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 90,
        size: kind === 'debris' ? 4 + Math.random() * 6 : 2.5 + Math.random() * 4.5,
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

  private spawnFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    scale: number
  ): void {
    this.floatingTexts.push({
      x,
      y,
      vy: -55,
      text,
      color,
      scale,
      life: 1.15,
      maxLife: 1.15,
    });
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
      if (pt.angle !== undefined && pt.angVel !== undefined) {
        pt.angle += pt.angVel * dt;
      }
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
        this.lightningArcs.push({
          points: pts,
          color: '#fef08a',
          life: 0.32,
          maxLife: 0.32,
        });
      }
    } else if (
      weaponId === 'cryo_cannon' ||
      weaponId === 'frost_lance' ||
      weaponId === 'frost_katana'
    ) {
      gameAudio.playIceShatter();
      this.spawnBurst(x, y, '#a5f3fc', 18, 'debris');
      this.spawnShockwave(x, y, Math.max(55, blastRadius), '#22d3ee');
    } else if (weaponId === 'void_orb' || weaponId === 'hellfire_skull') {
      this.spawnShockwave(x, y, Math.max(70, blastRadius * 1.25), '#d946ef');
      this.spawnBurst(x, y, coreColor, 18, 'ember');
    }
  }

  private spawnClusterBomblets(parent: ProjectileState): void {
    const offsets = [-180, 0, 180];
    for (const vxOffset of offsets) {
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
      b.vy += GRAVITY * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += 9 * dt;
      b.trail.push({ x: b.x, y: b.y, alpha: 0.85 });
      if (b.trail.length > 10) b.trail.shift();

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

  private spawnShockwave(x: number, y: number, maxRadius: number, color: string): void {
    this.shockwaves.push({
      x,
      y,
      radius: 10,
      maxRadius,
      color,
      life: 0.36,
      maxLife: 0.36,
    });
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
      if (this.lightningArcs[i].life <= 0) {
        this.lightningArcs.splice(i, 1);
      }
    }
  }

  private dispatchMatchSummary(): void {
    if (this.summaryDispatched) return;
    this.summaryDispatched = true;
    const winner: 'P1' | 'P2' = this.p2.hp <= 0 ? 'P1' : 'P2';
    const mySlot = this.config.mode === 'ONLINE_MABAR' ? (this.config.localSlot ?? 'P1') : 'P1';
    const isWin = winner === mySlot;
    const myHeadshots = mySlot === 'P2' ? this.stats.p2Headshots : this.stats.p1Headshots;
    const earnedGold =
      (isWin ? 140 : 45) + myHeadshots * 25 + this.stats.destructiblesBroken * 15;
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
      p1Hp: this.p1.hp,
      p1MaxHp: this.p1.maxHp,
      p1WeaponId: this.p1.weaponId,
      p1LastShot: this.p1.lastShot,
      p1DotTurns: this.p1.dot ? { type: this.p1.dot.type, turns: this.p1.dot.turns } : null,
      p2Hp: this.p2.hp,
      p2MaxHp: this.p2.maxHp,
      p2WeaponId: this.p2.weaponId,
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

  private render(): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#0c0d12';
    ctx.fillRect(0, 0, w, h);

    if (this.bgImage) {
      const parallaxOffset = (this.camX - WORLD_WIDTH / 2) * 0.14;
      const scale = Math.max((w + 260) / this.bgImage.width, (h + 120) / this.bgImage.height);
      const drawW = this.bgImage.width * scale;
      const drawH = this.bgImage.height * scale;
      ctx.drawImage(
        this.bgImage,
        w / 2 - drawW / 2 - parallaxOffset,
        h / 2 - drawH / 2 - 20,
        drawW,
        drawH
      );
      ctx.fillStyle = 'rgba(10, 12, 18, 0.28)';
      ctx.fillRect(0, 0, w, h);
    }

    ctx.save();
    const shakeX = (Math.random() - 0.5) * this.shakeIntensity;
    const shakeY = (Math.random() - 0.5) * this.shakeIntensity;
    const responsiveScale = Math.min(w / 1280, h / 660) * 1.04;
    const zoom = this.camZoom * Math.max(0.54, responsiveScale);

    ctx.translate(w / 2 + shakeX, h / 2 + shakeY);
    ctx.scale(zoom, zoom);
    ctx.translate(-this.camX, -this.camY);

    this.drawDistantDragon(ctx);

    const magmaGlow = ctx.createLinearGradient(0, 620, 0, 960);
    magmaGlow.addColorStop(0, 'rgba(234, 88, 12, 0)');
    magmaGlow.addColorStop(0.55, 'rgba(234, 88, 12, 0.25)');
    magmaGlow.addColorStop(1, 'rgba(249, 115, 22, 0.65)');
    ctx.fillStyle = magmaGlow;
    ctx.fillRect(480, 620, 1240, 340);

    this.drawArenaTerrain(ctx);

    for (const e of this.ambientEmbers) {
      ctx.fillStyle = `rgba(251, 146, 60, ${e.a})`;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const prop of this.destructibles) {
      this.drawDestructibleProp(ctx, prop);
    }

    for (const sw of this.stuckWeapons) {
      drawWeaponSprite(ctx, sw.weaponId, sw.x, sw.y, sw.angle, 0.85, this.worldTime);
    }

    for (const f of [this.p1, this.p2]) {
      if (f.ragdoll) {
        drawRagdollLimbs(
          ctx,
          f.charId,
          f.ragdoll,
          this.phase === 'FINISHER_SLOWMO' || this.phase === 'FINISHED',
          this.worldTime
        );
      } else {
        const isCurrent = this.turn === f.id;
        const pulling =
          isCurrent &&
          ((this.phase === 'AIM' && this.isDragging) ||
            this.phase === 'AI_THINKING' ||
            (this.phase === 'REMOTE_WAIT' && this.remotePulling));
        const isKiller = this.finisherWinner === f.id;
        drawCharacterRig(ctx, f.charId, {
          x: f.x,
          y: f.y,
          facing: f.facing,
          aimAngleRad: (this.aimAngleDeg * Math.PI) / 180,
          aimPull: pulling
            ? this.phase === 'AI_THINKING'
              ? 0.75
              : this.aimPowerPct / 100
            : 0,
          throwSwing: f.throwSwing,
          hitFlash: f.hitFlash,
          flourishTimer: 0,
          time: this.worldTime,
          weaponId: f.weaponId,
          hpRatio: f.hp / f.maxHp,
          dotType: f.dot ? f.dot.type : null,
          killerAura: isKiller ? 1 : 0,
          windSpeed: this.wind,
        });
      }
    }

    // Swooping High Dragon descending to incinerate defeated fighter
    if (
      (this.phase === 'FINISHER_SLOWMO' || this.phase === 'FINISHED') &&
      this.finisherTarget
    ) {
      const finisherProgress = Math.min(
        1,
        Math.max(0, 1 - this.slowMoTimer / this.slowMoDuration)
      );
      const loser = this.p1.hp <= 0 ? this.p1 : this.p2;
      const focus = loser.ragdoll ? loser.ragdoll[0] : this.finisherTarget;
      drawSwoopingDragonFinisher(
        ctx,
        focus.x,
        Math.min(640, focus.y + 30),
        finisherProgress,
        this.worldTime
      );
    }

    if (this.canLocalControl()) {
      this.drawAimPreview(ctx);
    }

    if (this.projectile?.active) {
      this.drawProjectile(ctx, this.projectile);
    }

    for (const sub of this.subBomblets) {
      if (sub.active) {
        this.drawProjectile(ctx, sub);
      }
    }

    for (const sw of this.shockwaves) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.max(0, (sw.life / sw.maxLife) * 0.75);
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const arc of this.lightningArcs) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.max(0, arc.life / arc.maxLife);
      ctx.strokeStyle = arc.color;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      arc.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
      ctx.restore();
    }

    for (const pt of this.particles) {
      ctx.save();
      if (pt.kind === 'spark' || pt.kind === 'ember') {
        ctx.globalCompositeOperation = 'lighter';
      }
      ctx.globalAlpha = pt.alpha;
      ctx.translate(pt.x, pt.y);
      if (pt.angle) ctx.rotate(pt.angle);
      ctx.fillStyle = pt.color;
      if (pt.kind === 'debris') {
        ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size * 0.75);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    for (const ft of this.floatingTexts) {
      ctx.save();
      const alpha = Math.min(1, ft.life * 2);
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${Math.round(22 * ft.scale)}px "Cinzel", serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#090d14';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    ctx.restore();

    if (this.phase === 'FINISHER_SLOWMO') {
      const vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.28, w / 2, h / 2, w * 0.7);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(127, 29, 29, 0.55)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }

    // Screen-space tactile touch pullback tether for mobile landscape aiming
    if (this.isDragging && this.phase === 'AIM') {
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.dragStart.x, this.dragStart.y, 24, 0, Math.PI * 2);
      ctx.stroke();

      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(this.dragStart.x, this.dragStart.y);
      ctx.lineTo(this.dragCurrent.x, this.dragCurrent.y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(249, 115, 22, 0.85)';
      ctx.beginPath();
      ctx.arc(this.dragCurrent.x, this.dragCurrent.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawDistantDragon(ctx: CanvasRenderingContext2D): void {
    const dx = this.dragonFlyX;
    const dy = 165 + Math.sin(this.worldTime * 1.4) * 18;
    drawRealisticFlyingDragon(ctx, dx, dy, 0.58, 1, this.worldTime, 5.4);

    // Secondary smaller distant wyvern patrolling higher in the caldera sky
    const dx2 = ((dx * 0.65 + 1400) % 2600) - 200;
    const dy2 = 96 + Math.cos(this.worldTime * 1.1) * 12;
    drawRealisticFlyingDragon(ctx, dx2, dy2, 0.34, 1, this.worldTime + 1.8, 6.2);
  }

  private drawArenaTerrain(ctx: CanvasRenderingContext2D): void {
    const t = this.worldTime;

    // Distant jagged volcanic caldera ridge silhouette for atmospheric depth
    ctx.save();
    ctx.fillStyle = 'rgba(13, 15, 22, 0.72)';
    ctx.beginPath();
    ctx.moveTo(-200, 620);
    ctx.lineTo(120, 410);
    ctx.lineTo(380, 505);
    ctx.lineTo(740, 355);
    ctx.lineTo(1060, 480);
    ctx.lineTo(1420, 330);
    ctx.lineTo(1820, 470);
    ctx.lineTo(2400, 390);
    ctx.lineTo(2400, 660);
    ctx.lineTo(-200, 660);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Bubbling molten magma river below the chasm
    const lavaGrad = ctx.createLinearGradient(0, 815, 0, 960);
    lavaGrad.addColorStop(0, 'rgba(185, 28, 28, 0.85)');
    lavaGrad.addColorStop(0.35, '#ea580c');
    lavaGrad.addColorStop(0.75, '#facc15');
    lavaGrad.addColorStop(1, '#fef08a');
    ctx.fillStyle = lavaGrad;
    ctx.beginPath();
    ctx.moveTo(460, 845);
    for (let lx = 460; lx <= 1740; lx += 35) {
      const wave = Math.sin(lx * 0.018 + t * 2.2) * 7 + Math.cos(lx * 0.04 - t * 1.5) * 4;
      ctx.lineTo(lx, 845 + wave);
    }
    ctx.lineTo(1740, 980);
    ctx.lineTo(460, 980);
    ctx.closePath();
    ctx.fill();

    // Glowing magma blisters along river surface
    for (let i = 0; i < 9; i++) {
      const bx = 560 + i * 132 + Math.sin(t * 0.7 + i) * 18;
      const bCycle = (t * 0.8 + i * 0.37) % 1;
      const br = 4 + bCycle * 10;
      ctx.fillStyle = `rgba(254, 240, 138, ${(1 - bCycle) * 0.75})`;
      ctx.beginPath();
      ctx.ellipse(bx, 852 - bCycle * 6, br, br * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Helper for basalt volcanic cliff blocks with magma fissures
    const drawBasaltCliff = (isLeft: boolean) => {
      const cliffGrad = ctx.createLinearGradient(0, 580, 0, 960);
      cliffGrad.addColorStop(0, '#232836');
      cliffGrad.addColorStop(0.35, '#141720');
      cliffGrad.addColorStop(1, '#090b10');
      ctx.fillStyle = cliffGrad;

      ctx.beginPath();
      if (isLeft) {
        ctx.moveTo(-100, 592);
        ctx.lineTo(540, 592);
        ctx.lineTo(575, 650);
        ctx.lineTo(545, 735);
        ctx.lineTo(568, 825);
        ctx.lineTo(510, 980);
        ctx.lineTo(-100, 980);
      } else {
        ctx.moveTo(1660, 592);
        ctx.lineTo(2300, 592);
        ctx.lineTo(2300, 980);
        ctx.lineTo(1690, 980);
        ctx.lineTo(1632, 825);
        ctx.lineTo(1655, 735);
        ctx.lineTo(1625, 650);
      }
      ctx.closePath();
      ctx.fill();

      // Pulsing glowing magma veins inside cliff face
      const pulse = 0.55 + Math.sin(t * 2.4 + (isLeft ? 0 : 1.7)) * 0.25;
      ctx.save();
      ctx.strokeStyle = `rgba(249, 115, 22, ${pulse})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      if (isLeft) {
        ctx.moveTo(220, 620);
        ctx.lineTo(275, 680);
        ctx.lineTo(255, 745);
        ctx.lineTo(310, 820);
        ctx.moveTo(410, 610);
        ctx.lineTo(445, 695);
        ctx.lineTo(495, 760);
      } else {
        ctx.moveTo(1980, 620);
        ctx.lineTo(1925, 685);
        ctx.lineTo(1950, 755);
        ctx.lineTo(1890, 830);
        ctx.moveTo(1790, 615);
        ctx.lineTo(1755, 700);
        ctx.lineTo(1705, 770);
      }
      ctx.stroke();
      ctx.restore();

      // Lit rim edge along platform top
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      if (isLeft) {
        ctx.moveTo(-100, 592);
        ctx.lineTo(540, 592);
      } else {
        ctx.moveTo(1660, 592);
        ctx.lineTo(2300, 592);
      }
      ctx.stroke();
    };

    drawBasaltCliff(true);
    drawBasaltCliff(false);

    // Flaming Iron Braziers at both bridgeheads
    const drawBrazier = (bx: number, by: number) => {
      ctx.save();
      ctx.translate(bx, by);
      // Iron pedestal & bowl
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(-8, -20);
      ctx.lineTo(8, -20);
      ctx.lineTo(12, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(-17, -34);
      ctx.lineTo(17, -34);
      ctx.lineTo(11, -20);
      ctx.lineTo(-11, -20);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Flickering flame + additive glow
      ctx.globalCompositeOperation = 'lighter';
      const flicker = Math.sin(t * 16 + bx) * 4;
      const fg = ctx.createRadialGradient(0, -44, 2, 0, -44, 28);
      fg.addColorStop(0, '#fef08a');
      fg.addColorStop(0.45, 'rgba(249, 115, 22, 0.85)');
      fg.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, -44, 28, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(-8, -34);
      ctx.quadraticCurveTo(-5, -52, flicker * 0.5, -62 - Math.abs(flicker));
      ctx.quadraticCurveTo(6, -52, 8, -34);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    drawBrazier(524, 592);
    drawBrazier(1676, 592);

    // Bridge anchor posts
    for (const px of [544, 1656]) {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(px - 6, 554, 12, 40);
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px - 6, 554, 12, 40);
    }

    // Upper suspension chain cable with individual iron links
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 544; x <= 1656; x += 18) {
      const y = this.getGroundYAt(x) - 34;
      if (x === 544) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Vertical drop chains every 76px
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2;
    for (let x = 580; x <= 1620; x += 76) {
      const gy = this.getGroundYAt(x);
      ctx.beginPath();
      ctx.moveTo(x, gy - 34);
      ctx.lineTo(x, gy);
      ctx.stroke();
    }

    // Main lower iron suspension chain spine
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    for (let x = 540; x <= 1660; x += 20) {
      const y = this.getGroundYAt(x);
      if (x === 540) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

      // 3D-beveled bridge deck planks with warm lava bounce highlight underneath
    for (let x = 560; x <= 1640; x += 36) {
      const y = this.getGroundYAt(x);
      const plankGrad = ctx.createLinearGradient(x, y - 4, x, y + 7);
      plankGrad.addColorStop(0, '#475569');
      plankGrad.addColorStop(0.55, '#1e293b');
      plankGrad.addColorStop(1, '#7c2d12');
      ctx.fillStyle = plankGrad;
      ctx.fillRect(x - 14, y - 3.5, 28, 10);
      ctx.strokeStyle = '#090d14';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(x - 14, y - 3.5, 28, 10);
    }

    // Persistent explosion scorch marks on basalt cliff platforms
    for (const sc of this.scorchMarks) {
      const sg = ctx.createRadialGradient(sc.x, sc.y, 2, sc.x, sc.y, sc.radius);
      sg.addColorStop(0, 'rgba(9, 9, 11, 0.92)');
      sg.addColorStop(0.5, 'rgba(124, 45, 18, 0.55)');
      sg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(sc.x, sc.y + 1, sc.radius, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawDestructibleProp(ctx: CanvasRenderingContext2D, prop: DestructibleProp): void {
    const hpRatio = prop.hp / prop.maxHp;
    ctx.save();
    ctx.translate(prop.x, prop.y);
    if (prop.kind === 'pillar') {
      // Beveled stone monolith gradient
      const sg = ctx.createLinearGradient(-prop.width / 2, 0, prop.width / 2, 0);
      sg.addColorStop(0, prop.hitFlash > 0.1 ? '#e2e8f0' : '#475569');
      sg.addColorStop(0.55, prop.hitFlash > 0.1 ? '#cbd5e1' : '#334155');
      sg.addColorStop(1, '#1e293b');
      ctx.fillStyle = sg;
      ctx.fillRect(-prop.width / 2, -prop.height, prop.width, prop.height);
      // Capstone & plinth
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-prop.width / 2 - 4, -prop.height, prop.width + 8, 12);
      ctx.fillRect(-prop.width / 2 - 4, -10, prop.width + 8, 10);
      ctx.strokeStyle = '#090d14';
      ctx.lineWidth = 2;
      ctx.strokeRect(-prop.width / 2, -prop.height, prop.width, prop.height);

      // Glowing carved dragon rune
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-6, -prop.height + 26);
      ctx.lineTo(6, -prop.height + 44);
      ctx.lineTo(-6, -prop.height + 62);
      ctx.lineTo(4, -prop.height + 76);
      ctx.stroke();

      // Progressive fracture cracks when damaged
      if (hpRatio < 0.7) {
        ctx.strokeStyle = '#090d14';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-prop.width / 2, -prop.height * 0.5);
        ctx.lineTo(-4, -prop.height * 0.38);
        ctx.lineTo(8, -prop.height * 0.45);
        ctx.stroke();
      }
    } else {
      // Iron-strapped timber crate
      const cg = ctx.createLinearGradient(-prop.width / 2, -prop.height, prop.width / 2, 0);
      cg.addColorStop(0, prop.hitFlash > 0.1 ? '#fde68a' : '#92400e');
      cg.addColorStop(1, '#451a03');
      ctx.fillStyle = cg;
      ctx.fillRect(-prop.width / 2, -prop.height, prop.width, prop.height);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3;
      ctx.strokeRect(-prop.width / 2, -prop.height, prop.width, prop.height);
      ctx.beginPath();
      ctx.moveTo(-prop.width / 2, -prop.height);
      ctx.lineTo(prop.width / 2, 0);
      ctx.moveTo(prop.width / 2, -prop.height);
      ctx.lineTo(-prop.width / 2, 0);
      ctx.strokeStyle = '#292524';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      if (hpRatio < 0.65) {
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-10, -prop.height + 6);
        ctx.lineTo(2, -prop.height * 0.4);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawAimPreview(ctx: CanvasRenderingContext2D): void {
    const shooter = this.turn === 'P1' ? this.p1 : this.p2;
    const weapon = WEAPONS[shooter.weaponId];
    const rad = (this.aimAngleDeg * Math.PI) / 180;
    const speed = MAX_LAUNCH_SPEED * (this.aimPowerPct / 100) * weapon.speedMultiplier;

    let x = shooter.x + shooter.facing * 24;
    let y = shooter.y - 78;
    let vx = Math.cos(rad) * speed * shooter.facing;
    let vy = -Math.sin(rad) * speed;

    // Subtle charge tension ring around throwing hand while aiming
    if (this.isDragging) {
      ctx.save();
      ctx.strokeStyle = weapon.coreColor;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 14 + (this.aimPowerPct / 100) * 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const dots = 16;
    const dt = 0.036;
    const windAccel = this.wind * 42 * weapon.windFactor;
    for (let i = 1; i <= dots; i++) {
      vx += windAccel * dt;
      vy += GRAVITY * weapon.gravityScale * dt;
      x += vx * dt;
      y += vy * dt;

      const alpha = (1 - i / (dots + 1)) * 0.85;
      ctx.fillStyle = i <= 4 ? weapon.coreColor : `rgba(251, 191, 36, ${alpha})`;
      ctx.globalAlpha = i <= 4 ? 0.9 : alpha;
      ctx.beginPath();
      ctx.arc(x, y, 4.4 - i * 0.17, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawProjectile(ctx: CanvasRenderingContext2D, p: ProjectileState): void {
    const weapon = WEAPONS[p.weaponId];

    if (p.trail.length > 1) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 1; i < p.trail.length; i++) {
        const a = p.trail[i - 1];
        const b = p.trail[i];
        ctx.strokeStyle = weapon.trailColor;
        ctx.globalAlpha = Math.max(0, b.alpha * 0.8);
        ctx.lineWidth = 2 + (i / p.trail.length) * 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Dynamic radial bloom around projectile in flight
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const pg = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 26);
    pg.addColorStop(0, weapon.coreColor);
    pg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    drawWeaponSprite(ctx, p.weaponId, p.x, p.y, p.angle, 1.05, this.worldTime);
  }
}
