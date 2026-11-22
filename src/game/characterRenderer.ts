import { CHARACTERS } from './catalog';
import { CharacterId, WeaponId } from './types';

export interface CharacterRenderPose {
  x: number;
  y: number;
  facing: 1 | -1;
  aimAngleRad: number;
  aimPull: number;
  throwSwing: number;
  hitFlash: number;
  flourishTimer: number;
  time: number;
  weaponId: WeaponId;
  hpRatio: number;
  dotType?: 'poison' | 'burn' | null;
  killerAura?: number; // 0..1 intense executioner aura when scoring a kill
  burning?: boolean; // engulfed in dragonfire during finisher
  windSpeed?: number; // arena wind m/s for dynamic cloth sway
}

export interface RagdollLimb {
  id: 'torso' | 'head' | 'armL' | 'armR' | 'legL' | 'legR';
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  angVel: number;
  length: number;
  width: number;
}

export function drawWeaponSprite(
  ctx: CanvasRenderingContext2D,
  weaponId: WeaponId,
  x: number,
  y: number,
  angle: number,
  scale = 1,
  time = 0
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  switch (weaponId) {
    case 'tactical_knife': {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-16, -3, 12, 6);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(-5, -6, 3, 12);
      ctx.beginPath();
      ctx.moveTo(-2, -4);
      ctx.lineTo(18, -2);
      ctx.lineTo(24, 0);
      ctx.lineTo(16, 4);
      ctx.lineTo(-2, 4);
      ctx.closePath();
      const grad = ctx.createLinearGradient(-2, -4, 24, 4);
      grad.addColorStop(0, '#94a3b8');
      grad.addColorStop(0.5, '#f8fafc');
      grad.addColorStop(1, '#64748b');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      break;
    }
    case 'venom_kunai': {
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(-16, 0, 4.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-12, -2, 10, 4);
      ctx.beginPath();
      ctx.moveTo(-2, -5.5);
      ctx.lineTo(22, 0);
      ctx.lineTo(-2, 5.5);
      ctx.closePath();
      const vg = ctx.createLinearGradient(-2, 0, 22, 0);
      vg.addColorStop(0, '#059669');
      vg.addColorStop(1, '#6ee7b7');
      ctx.fillStyle = vg;
      ctx.fill();
      ctx.strokeStyle = '#a7f3d0';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      break;
    }
    case 'obsidian_axe': {
      ctx.fillStyle = '#451a03';
      ctx.fillRect(-4, -18, 5, 34);
      ctx.beginPath();
      ctx.moveTo(1, -16);
      ctx.quadraticCurveTo(18, -14, 18, -2);
      ctx.quadraticCurveTo(10, 2, 1, -2);
      ctx.closePath();
      const ag = ctx.createLinearGradient(1, -16, 18, 0);
      ag.addColorStop(0, '#1e1b4b');
      ag.addColorStop(1, '#312e81');
      ctx.fillStyle = ag;
      ctx.fill();
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 2;
      ctx.stroke();
      break;
    }
    case 'plasma_grenade': {
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#38bdf8';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 4.5 + Math.sin(time * 18) * 1.2, 0, Math.PI * 2);
      ctx.fillStyle = '#bae6fd';
      ctx.fill();
      break;
    }
    case 'mini_rocket': {
      const rg = ctx.createLinearGradient(0, -5, 0, 5);
      rg.addColorStop(0, '#94a3b8');
      rg.addColorStop(0.5, '#475569');
      rg.addColorStop(1, '#1e293b');
      ctx.fillStyle = rg;
      ctx.fillRect(-16, -5, 24, 10);
      ctx.beginPath();
      ctx.moveTo(8, -5);
      ctx.lineTo(20, 0);
      ctx.lineTo(8, 5);
      ctx.closePath();
      ctx.fillStyle = '#ef4444';
      ctx.fill();
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(-16, -5);
      ctx.lineTo(-22, -10);
      ctx.lineTo(-10, -5);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-16, 5);
      ctx.lineTo(-22, 10);
      ctx.lineTo(-10, 5);
      ctx.fill();
      break;
    }
    case 'laser_bolt': {
      const grad = ctx.createLinearGradient(-22, 0, 22, 0);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
      grad.addColorStop(0.5, '#38bdf8');
      grad.addColorStop(1, '#ffffff');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(-22, -3.5, 44, 7, 3.5);
      ctx.fill();
      break;
    }
    case 'dragon_fireball': {
      const pulse = 1 + Math.sin(time * 16) * 0.14;
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 15 * pulse);
      g.addColorStop(0, '#fef08a');
      g.addColorStop(0.45, '#f97316');
      g.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 15 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fffbeb';
      ctx.beginPath();
      ctx.arc(2, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'void_orb': {
      const pulse = 1 + Math.cos(time * 14) * 0.12;
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 16 * pulse);
      g.addColorStop(0, '#fae8ff');
      g.addColorStop(0.45, '#c026d3');
      g.addColorStop(1, 'rgba(88, 28, 135, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 16 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f0abfc';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 9, time * 4, time * 4 + Math.PI * 1.4);
      ctx.stroke();
      break;
    }
    case 'shuriken_star': {
      ctx.fillStyle = '#e2e8f0';
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 2);
        ctx.beginPath();
        ctx.moveTo(0, -4);
        ctx.lineTo(17, 0);
        ctx.lineTo(0, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'crimson_chakram': {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(-13, -2, 7, 4);
      break;
    }
    case 'frost_katana': {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-18, -2.5, 11, 5);
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(-7, -6, 3, 12);
      ctx.beginPath();
      ctx.moveTo(-4, -3.5);
      ctx.quadraticCurveTo(10, -4, 24, -1);
      ctx.lineTo(20, 3.5);
      ctx.lineTo(-4, 3.5);
      ctx.closePath();
      ctx.fillStyle = '#a5f3fc';
      ctx.fill();
      ctx.strokeStyle = '#0891b2';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      break;
    }
    case 'shadow_scythe': {
      ctx.fillStyle = '#18181b';
      ctx.fillRect(-4, -20, 4.5, 38);
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.quadraticCurveTo(22, -16, 18, 4);
      ctx.quadraticCurveTo(10, -6, 0, -7);
      ctx.closePath();
      ctx.fillStyle = '#be123c';
      ctx.fill();
      ctx.strokeStyle = '#fda4af';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      break;
    }
    case 'golden_spear': {
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-22, -2, 30, 4);
      ctx.beginPath();
      ctx.moveTo(8, -6);
      ctx.lineTo(27, 0);
      ctx.lineTo(8, 6);
      ctx.closePath();
      ctx.fillStyle = '#fbbf24';
      ctx.fill();
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      break;
    }
    case 'twin_fangs': {
      ctx.fillStyle = '#14532d';
      ctx.fillRect(-16, -2.5, 10, 5);
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-6, -8);
      ctx.lineTo(6, -6);
      ctx.moveTo(-6, 8);
      ctx.lineTo(6, 6);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-6, -3);
      ctx.lineTo(23, 0);
      ctx.lineTo(-6, 3);
      ctx.closePath();
      ctx.fillStyle = '#34d399';
      ctx.fill();
      break;
    }
    case 'saw_cleaver': {
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI * 2) / 12;
        const r = i % 2 === 0 ? 15 : 10;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'magma_mortar': {
      ctx.fillStyle = '#292524';
      ctx.beginPath();
      ctx.roundRect(-14, -9, 24, 18, 8);
      ctx.fill();
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(4, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'cryo_cannon': {
      ctx.fillStyle = '#0e7490';
      ctx.beginPath();
      ctx.roundRect(-14, -7, 26, 14, 5);
      ctx.fill();
      ctx.strokeStyle = '#cffafe';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(-6, -4, 12, 8);
      break;
    }
    case 'railgun_slug': {
      const grad = ctx.createLinearGradient(-20, 0, 24, 0);
      grad.addColorStop(0, '#059669');
      grad.addColorStop(0.6, '#34d399');
      grad.addColorStop(1, '#ffffff');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-20, -3);
      ctx.lineTo(14, -3);
      ctx.lineTo(25, 0);
      ctx.lineTo(14, 3);
      ctx.lineTo(-20, 3);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'cluster_bomb': {
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.fillStyle = '#fca5a5';
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + time * 3;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 6, Math.sin(a) * 6, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'tesla_coil': {
      ctx.fillStyle = '#312e81';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-6, -2);
      ctx.lineTo(0, -6);
      ctx.lineTo(-1, 2);
      ctx.lineTo(6, -1);
      ctx.strokeStyle = '#fef08a';
      ctx.stroke();
      break;
    }
    case 'flintlock_shot': {
      const g = ctx.createRadialGradient(-3, -3, 2, 0, 0, 12);
      g.addColorStop(0, '#94a3b8');
      g.addColorStop(1, '#1e293b');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      break;
    }
    case 'acid_flask': {
      ctx.fillStyle = '#14532d';
      ctx.beginPath();
      ctx.arc(0, 3, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#bbf7d0';
      ctx.fillRect(-3.5, -12, 7, 7);
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.arc(-2, 4, 4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'phoenix_feather': {
      ctx.beginPath();
      ctx.moveTo(-20, 0);
      ctx.quadraticCurveTo(0, -9, 24, 0);
      ctx.quadraticCurveTo(0, 9, -20, 0);
      ctx.closePath();
      const fg = ctx.createLinearGradient(-20, 0, 24, 0);
      fg.addColorStop(0, '#dc2626');
      fg.addColorStop(0.55, '#f97316');
      fg.addColorStop(1, '#fef08a');
      ctx.fillStyle = fg;
      ctx.fill();
      break;
    }
    case 'meteor_shard': {
      const mg = ctx.createRadialGradient(0, 0, 2, 0, 0, 16);
      mg.addColorStop(0, '#fef08a');
      mg.addColorStop(0.5, '#ea580c');
      mg.addColorStop(1, 'rgba(154, 52, 18, 0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#431407';
      ctx.beginPath();
      ctx.moveTo(-9, -6);
      ctx.lineTo(5, -9);
      ctx.lineTo(11, 2);
      ctx.lineTo(2, 10);
      ctx.lineTo(-10, 5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      break;
    }
    case 'frost_lance': {
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      ctx.lineTo(8, -5);
      ctx.lineTo(26, 0);
      ctx.lineTo(8, 5);
      ctx.closePath();
      ctx.fillStyle = '#67e8f9';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      break;
    }
    case 'lightning_trident': {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      ctx.lineTo(-6, -5);
      ctx.lineTo(2, 4);
      ctx.lineTo(22, 0);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      break;
    }
    case 'chrono_disc': {
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 7, time * 5, time * 5 + Math.PI * 1.5);
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'hellfire_skull': {
      const hg = ctx.createRadialGradient(0, 0, 2, 0, 0, 18);
      hg.addColorStop(0, '#fae8ff');
      hg.addColorStop(0.45, '#c026d3');
      hg.addColorStop(1, 'rgba(88, 28, 135, 0)');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(0, -1, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d946ef';
      ctx.fillRect(1, -3, 3.5, 3);
      ctx.fillRect(-4, -3, 3.5, 3);
      break;
    }
  }

  ctx.restore();
}

export function drawCharacterRig(
  ctx: CanvasRenderingContext2D,
  charId: CharacterId,
  pose: CharacterRenderPose
): void {
  const { x, y, facing, aimAngleRad, aimPull, throwSwing, hitFlash, flourishTimer, time } = pose;
  const def = CHARACTERS[charId];
  const vis = def.visual;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing, 1);

  const hoverOffset = vis.hover ? -7 + Math.sin(time * 3.1) * 3.5 : 0;

  // Ground contact shadow + subtle warm volcanic bounce shadow
  ctx.save();
  const shGrad = ctx.createRadialGradient(0, 2, 4, 0, 2, 28 * vis.bulk);
  shGrad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  shGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = shGrad;
  ctx.beginPath();
  ctx.ellipse(0, 2, 28 * vis.bulk, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Upgraded Killer Aura (when victor executes finisher!)
  if (pose.killerAura && pose.killerAura > 0.05) {
    ctx.save();
    const auraAlpha = Math.min(1, pose.killerAura);
    const pulse = 1 + Math.sin(time * 12) * 0.14;

    // Ground arcane sigil + double ring
    ctx.strokeStyle = vis.accent;
    ctx.globalAlpha = auraAlpha * 0.9;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, 48 * pulse, 13 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#fef08a';
    ctx.globalAlpha = auraAlpha * 0.65;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 34 * pulse, 9 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Additive vortex energy pillar
    ctx.globalCompositeOperation = 'lighter';
    const pillar = ctx.createLinearGradient(0, 10, 0, -180);
    pillar.addColorStop(0, vis.accent);
    pillar.addColorStop(0.45, `${vis.accent}99`);
    pillar.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = pillar;
    ctx.globalAlpha = auraAlpha * 0.55;
    ctx.beginPath();
    ctx.moveTo(-38 * pulse, 5);
    ctx.lineTo(-14, -180);
    ctx.lineTo(14, -180);
    ctx.lineTo(38 * pulse, 5);
    ctx.closePath();
    ctx.fill();

    // Ascending aura sparks
    for (let i = 0; i < 8; i++) {
      const sy = -((time * 110 + i * 24) % 140);
      const sx = Math.sin(time * 5 + i * 1.4) * 26;
      ctx.fillStyle = i % 2 === 0 ? '#fef08a' : vis.accent;
      ctx.globalAlpha = auraAlpha * (1 + sy / 150) * 0.85;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.translate(0, hoverOffset);

  const breathe = Math.sin(time * 3.2) * 1.8;
  const leanBack = -aimPull * 0.28 + throwSwing * 0.34;
  const bulk = vis.bulk;

  if (pose.dotType) {
    ctx.save();
    ctx.globalAlpha = 0.26 + Math.sin(time * 9) * 0.1;
    ctx.fillStyle = pose.dotType === 'poison' ? '#10b981' : '#f97316';
    ctx.beginPath();
    ctx.ellipse(0, -56, 28, 56, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const windSway = (pose.windSpeed ?? 0) * 1.6 * pose.facing;

  // Cloaks / Wings / Ribbons behind body with depth folds & wind physics
  if (vis.cloakStyle !== 'none') {
    const sway = Math.sin(time * 4.5) * 6 - aimPull * 12 + windSway;
    ctx.save();
    if (vis.cloakStyle === 'wings' || vis.cloakStyle === 'void_wings') {
      const isVoid = vis.cloakStyle === 'void_wings';
      const flap = Math.sin(time * 4) * 6;
      const wg = ctx.createLinearGradient(-6, -90, -56, -40);
      wg.addColorStop(0, isVoid ? '#581c87' : '#ffffff');
      wg.addColorStop(1, isVoid ? '#1e0536' : '#94a3b8');
      ctx.fillStyle = wg;
      ctx.strokeStyle = isVoid ? '#e879f9' : '#fbbf24';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-6, -78 + breathe);
      ctx.quadraticCurveTo(-48, -108 + flap, -55, -46 + flap);
      ctx.quadraticCurveTo(-38, -50, -30, -38 + flap * 0.5);
      ctx.quadraticCurveTo(-20, -45, -8, -58);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (vis.cloakStyle === 'astral') {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(-4, -68 + breathe, 33, -Math.PI * 0.85, Math.PI * 0.65);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.45)';
      ctx.lineWidth = 6;
      ctx.stroke();
    } else {
      const baseCol =
        vis.cloakStyle === 'ice'
          ? '#0e7490'
          : vis.cloakStyle === 'shadow'
            ? '#18181b'
            : vis.cloakStyle === 'ribbons'
              ? '#e11d48'
              : '#7f1d1d';
      const darkCol =
        vis.cloakStyle === 'ice'
          ? '#041c24'
          : vis.cloakStyle === 'shadow'
            ? '#050507'
            : vis.cloakStyle === 'ribbons'
              ? '#881337'
              : '#3b0707';
      const cg = ctx.createLinearGradient(-6, -84, -36 + sway, -6);
      cg.addColorStop(0, baseCol);
      cg.addColorStop(1, darkCol);
      ctx.beginPath();
      ctx.moveTo(-6, -84 + breathe);
      ctx.quadraticCurveTo(-30 + sway * 0.4, -42, -36 + sway, -6);
      ctx.lineTo(-10 + sway * 0.3, -10);
      ctx.closePath();
      ctx.fillStyle = cg;
      ctx.fill();
      ctx.strokeStyle = vis.trim;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Articulated 2.5D Legs with Knee Guards & Armored Boots
  const drawLeg = (hipX: number, kneeX: number, footX: number, footY: number, shade: string, isFront: boolean) => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = shade;
    ctx.lineWidth = 11.5 * bulk;
    ctx.beginPath();
    ctx.moveTo(hipX, -42 + breathe * 0.5);
    ctx.lineTo(kneeX, -21);
    ctx.stroke();

    ctx.lineWidth = 9.8 * bulk;
    ctx.beginPath();
    ctx.moveTo(kneeX, -21);
    ctx.lineTo(footX, footY);
    ctx.stroke();

    // Metallic knee guard
    if (isFront) {
      ctx.fillStyle = vis.trim;
      ctx.beginPath();
      ctx.arc(kneeX + 1, -21, 5.2 * bulk, -Math.PI * 0.6, Math.PI * 0.6);
      ctx.fill();
    }

    // Boot with sole highlight
    const bg = ctx.createLinearGradient(footX - 6, footY - 5, footX + 12, footY + 3);
    bg.addColorStop(0, '#334155');
    bg.addColorStop(1, '#090d16');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(footX - 6, footY - 4.5, 18, 7.5, 3);
    ctx.fill();
    ctx.strokeStyle = vis.trim;
    ctx.lineWidth = 1;
    ctx.stroke();
  };

  drawLeg(-5, -13, -18, 0, '#0f172a', false);
  drawLeg(6, 15, 16, 0, vis.secondary, true);

  // Volumetric Torso & Head
  ctx.save();
  ctx.translate(0, -44 + breathe * 0.6);
  ctx.rotate(leanBack);

  // Back arm
  ctx.save();
  ctx.translate(-8, -36);
  ctx.rotate(aimPull * 0.45 - 0.35);
  ctx.strokeStyle = vis.secondary;
  ctx.lineWidth = 9 * bulk;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(12, 16);
  ctx.lineTo(22, 10);
  ctx.stroke();
  ctx.restore();

  // Torso body with 2.5D cylindrical light-to-shadow gradient
  const torsoGrad = ctx.createLinearGradient(-15 * bulk, -42, 15 * bulk, 2);
  torsoGrad.addColorStop(0, vis.secondary);
  torsoGrad.addColorStop(0.55, vis.primary);
  torsoGrad.addColorStop(1, '#0b0e16');
  ctx.beginPath();
  ctx.moveTo(-12.5 * bulk, 2);
  ctx.lineTo(-16 * bulk, -42);
  ctx.lineTo(16 * bulk, -42);
  ctx.lineTo(12.5 * bulk, 2);
  ctx.closePath();
  ctx.fillStyle = torsoGrad;
  ctx.fill();
  ctx.strokeStyle = '#090d14';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Warm volcanic rim highlight along lower-right armor contour
  ctx.strokeStyle = 'rgba(251, 146, 60, 0.38)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-12 * bulk, 1);
  ctx.lineTo(12 * bulk, 1);
  ctx.lineTo(15.2 * bulk, -38);
  ctx.stroke();

  // Chestplate / Tactical Harness + Belt + Glowing Core Emblem
  ctx.fillStyle = vis.secondary;
  ctx.beginPath();
  ctx.roundRect(-10 * bulk, -38, 21 * bulk, 22, 4);
  ctx.fill();
  ctx.strokeStyle = vis.trim;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Waist belt & buckle
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-13 * bulk, -7, 26 * bulk, 5.5);
  ctx.fillStyle = vis.trim;
  ctx.fillRect(-2 * bulk, -7.5, 7 * bulk, 6.5);

  // Glowing chest emblem
  ctx.fillStyle = vis.accent;
  ctx.beginPath();
  ctx.arc(3.5, -27, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha = 0.65;
  ctx.beginPath();
  ctx.arc(2.5, -28, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Shoulder Pauldron armor
  const paulGrad = ctx.createRadialGradient(-4, -39, 1, -2, -37, 11 * bulk);
  paulGrad.addColorStop(0, vis.trim);
  paulGrad.addColorStop(0.6, vis.primary);
  paulGrad.addColorStop(1, '#090d14');
  ctx.fillStyle = paulGrad;
  ctx.beginPath();
  ctx.ellipse(-2, -37, 10.5 * bulk, 7.5 * bulk, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#090d14';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Head + Unique Headgear across all 15 characters
  ctx.save();
  ctx.translate(2, -55);
  ctx.rotate(-leanBack * 0.45);
  drawHeadgear(ctx, vis.headgear, vis.skin, vis.primary, vis.accent, vis.trim);
  ctx.restore();

  // Throwing Arm with Bracer & Weapon
  ctx.save();
  ctx.translate(-3, -34);

  let armAngle = 0.25 + Math.sin(time * 2.8) * 0.05;
  if (aimPull > 0) {
    armAngle = -aimAngleRad - Math.PI * 0.58 * aimPull;
  } else if (throwSwing > 0) {
    armAngle = -aimAngleRad + 0.55 * throwSwing;
  } else if (flourishTimer > 0) {
    armAngle = -0.7 + Math.sin(time * 18) * 0.35;
  }

  ctx.rotate(armAngle);
  ctx.strokeStyle = vis.primary;
  ctx.lineWidth = 10 * bulk;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(14, 6);
  ctx.lineTo(26, -4);
  ctx.stroke();

  // Forearm bracer highlight
  ctx.strokeStyle = vis.trim;
  ctx.lineWidth = 4.2 * bulk;
  ctx.beginPath();
  ctx.moveTo(15, 5);
  ctx.lineTo(24, -2);
  ctx.stroke();

  // Combat glove
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(27, -4, 5.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = vis.trim;
  ctx.lineWidth = 1;
  ctx.stroke();

  if (throwSwing <= 0.05) {
    const spinExtra =
      flourishTimer > 0 ? time * 20 : charId === 'viper' && aimPull === 0 ? Math.sin(time * 3.5) * 0.45 : 0;
    drawWeaponSprite(ctx, pose.weaponId, 28, -5, -0.3 + spinExtra, 0.85, time);
  }
  ctx.restore();
  ctx.restore();

  // Burning Dragonfire engulfing dying target
  if (pose.burning) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 8; i++) {
      const fx = Math.sin(time * 18 + i * 1.3) * 18;
      const fy = -18 - ((time * 95 + i * 16) % 92);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(249, 115, 22, 0.82)' : 'rgba(254, 240, 138, 0.8)';
      ctx.beginPath();
      ctx.arc(fx, fy, 11 + Math.sin(time * 12 + i) * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Low-HP battle damage sparks/smoke (< 35% HP)
  if (pose.hpRatio > 0 && pose.hpRatio < 0.35 && !pose.burning) {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const sy = -22 - ((time * 48 + i * 26) % 64);
      const sx = Math.sin(time * 7 + i * 2.1) * 11;
      ctx.fillStyle = i === 0 ? 'rgba(251, 146, 60, 0.75)' : 'rgba(148, 163, 184, 0.35)';
      ctx.beginPath();
      ctx.arc(sx, sy, i === 0 ? 2.4 : 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  if (hitFlash > 0.02) {
    ctx.globalAlpha = Math.min(0.75, hitFlash);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(0, -52, 26, 54, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function drawHeadgear(
  ctx: CanvasRenderingContext2D,
  headgear: CharacterId extends never ? never : ReturnType<typeof getVisualType>['headgear'],
  skin: string,
  primary: string,
  accent: string,
  trim: string
): void {
  // 3D-shaded head sphere
  const headGrad = ctx.createRadialGradient(-3, -4, 2, 0, 0, 13);
  headGrad.addColorStop(0, skin);
  headGrad.addColorStop(1, '#1e1b18');
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 12.2, 0, Math.PI * 2);
  ctx.fill();

  switch (headgear) {
    case 'hood_mask':
    case 'skull_hood': {
      ctx.fillStyle = headgear === 'skull_hood' ? '#e4e4e7' : '#0f172a';
      ctx.beginPath();
      ctx.arc(2, 3, 10.5, 0, Math.PI);
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.fillRect(4, -4, 5.2, 2.5);
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.arc(-1, -1, 14.2, Math.PI * 0.78, Math.PI * 2.08);
      ctx.lineTo(13, -5);
      ctx.lineTo(-13, 4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = trim;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      break;
    }
    case 'exosuit_visor':
    case 'golem_crest': {
      const hg = ctx.createLinearGradient(-13, -14, 14, 13);
      hg.addColorStop(0, trim);
      hg.addColorStop(0.45, primary);
      hg.addColorStop(1, '#090d14');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.roundRect(-13, -14, 27, 27, 8);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.fillRect(1, -5, 11, 4.5);
      ctx.fillRect(5, -5, 4, 9);
      break;
    }
    case 'dragon_horns':
    case 'abyssal_horns': {
      ctx.fillStyle = trim;
      ctx.beginPath();
      ctx.arc(0, -3, 13, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = headgear === 'abyssal_horns' ? '#e879f9' : '#fef08a';
      ctx.beginPath();
      ctx.moveTo(-6, -12);
      ctx.lineTo(-16, -28);
      ctx.lineTo(-1, -14);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(4, -12);
      ctx.lineTo(14, -27);
      ctx.lineTo(9, -11);
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.fillRect(5, -3, 4.5, 2.5);
      break;
    }
    case 'cryo_crown': {
      ctx.fillStyle = '#083344';
      ctx.beginPath();
      ctx.arc(0, 2, 11, 0, Math.PI);
      ctx.fill();
      ctx.fillStyle = '#a5f3fc';
      ctx.beginPath();
      ctx.moveTo(-10, -10);
      ctx.lineTo(-6, -22);
      ctx.lineTo(0, -12);
      ctx.lineTo(6, -23);
      ctx.lineTo(10, -10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.fillRect(4, -4, 5, 2.4);
      break;
    }
    case 'storm_helm':
    case 'cyber_monocle': {
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.arc(0, -2, 13, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.fillRect(3, -5, 9, 4);
      ctx.strokeStyle = trim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-6, -13);
      ctx.lineTo(-10, -22);
      ctx.stroke();
      break;
    }
    case 'winged_helm': {
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(0, -3, 13, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(-8, -8);
      ctx.lineTo(-22, -22);
      ctx.lineTo(-5, -14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.fillRect(5, -3, 4.5, 2.4);
      break;
    }
    case 'kitsune_mask': {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(-4, -12);
      ctx.lineTo(13, -3);
      ctx.lineTo(8, 11);
      ctx.lineTo(-6, 7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.fillRect(4, -3, 5, 2.4);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.moveTo(-6, -10);
      ctx.lineTo(-10, -22);
      ctx.lineTo(-1, -12);
      ctx.fill();
      break;
    }
    case 'astral_halo': {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(-2, -4, 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.fillRect(5, -3, 4.5, 2.4);
      break;
    }
    case 'plague_beak': {
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ca8a04';
      ctx.beginPath();
      ctx.moveTo(5, -4);
      ctx.lineTo(22, 2);
      ctx.lineTo(5, 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(6, -3, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'pirate_tricorne': {
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(-18, -6);
      ctx.lineTo(0, -21);
      ctx.lineTo(18, -6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = trim;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.fillRect(4, -3, 5, 2.2);
      break;
    }
    case 'ronin_kasa': {
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.moveTo(-24, -6);
      ctx.lineTo(0, -21);
      ctx.lineTo(24, -6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.fillRect(4, -3, 5, 2.2);
      break;
    }
  }
}

function getVisualType() {
  return CHARACTERS.viper.visual;
}

/**
 * Shared Anatomical Winged High Dragon renderer with articulated wing bones,
 * serrated tail spines, armored obsidian/crimson scales, horned skull, and glowing jaws.
 */
function drawDragonAnatomy(
  ctx: CanvasRenderingContext2D,
  options: {
    time: number;
    flapSpeed: number;
    jawOpen: number; // 0..1
    headAimAngle: number;
    isSilhouette?: boolean;
  }
): { mouthX: number; mouthY: number } {
  const { time, flapSpeed, jawOpen, headAimAngle, isSilhouette = false } = options;
  const wingPhase = time * flapSpeed;
  const shoulderFlap = Math.sin(wingPhase) * 26;
  const tipFlap = Math.sin(wingPhase - 0.65) * 46;
  const tailWave = Math.sin(time * 4.5) * 14;

  // === 1. FAR WING (behind torso) ===
  ctx.save();
  const farMembrane = isSilhouette ? 'rgba(20, 14, 22, 0.72)' : '#3b0712';
  const farGrad = ctx.createLinearGradient(-10, -20, -170, -110 + tipFlap);
  if (!isSilhouette) {
    farGrad.addColorStop(0, '#580a16');
    farGrad.addColorStop(0.7, '#2a050b');
    farGrad.addColorStop(1, '#120307');
  }
  ctx.fillStyle = isSilhouette ? farMembrane : farGrad;
  ctx.beginPath();
  ctx.moveTo(-18, -14);
  ctx.quadraticCurveTo(-78, -98 + shoulderFlap, -162, -74 + tipFlap);
  ctx.quadraticCurveTo(-132, -32 + tipFlap * 0.5, -114, -12 + shoulderFlap * 0.4);
  ctx.quadraticCurveTo(-82, -20, -64, 4);
  ctx.quadraticCurveTo(-40, -2, -24, 8);
  ctx.closePath();
  ctx.fill();
  if (!isSilhouette) {
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();

  // === 2. SERPENTINE TAIL WITH DORSAL SPINES & SPADE TIP ===
  ctx.save();
  const tailGrad = ctx.createLinearGradient(-50, 0, -195, 20 + tailWave);
  if (!isSilhouette) {
    tailGrad.addColorStop(0, '#27272a');
    tailGrad.addColorStop(0.6, '#18181b');
    tailGrad.addColorStop(1, '#7f1d1d');
  }
  ctx.strokeStyle = isSilhouette ? 'rgba(18, 16, 24, 0.8)' : tailGrad;
  ctx.lineWidth = 18;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-48, 8);
  ctx.bezierCurveTo(-98, 22 + tailWave * 0.4, -140, -12 + tailWave * 0.8, -188, 10 + tailWave);
  ctx.stroke();

  if (!isSilhouette) {
    // Tapered tail inner highlight + barb tip
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-54, 14);
    ctx.bezierCurveTo(-100, 27 + tailWave * 0.4, -140, -6 + tailWave * 0.8, -184, 13 + tailWave);
    ctx.stroke();

    // Spade tail blade
    ctx.fillStyle = '#991b1b';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-182, 8 + tailWave);
    ctx.lineTo(-212, -4 + tailWave);
    ctx.lineTo(-198, 14 + tailWave);
    ctx.lineTo(-210, 26 + tailWave);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // === 3. MUSCULAR CHEST, ARMORED SCUTES & DORSAL SPIKES ===
  ctx.save();
  // Dorsal spines along back
  ctx.fillStyle = isSilhouette ? 'rgba(24, 18, 28, 0.82)' : '#fbbf24';
  for (let i = 0; i < 6; i++) {
    const sx = -44 + i * 15;
    const sy = -18 - Math.sin((i / 5) * Math.PI) * 10;
    ctx.beginPath();
    ctx.moveTo(sx - 5, sy + 6);
    ctx.lineTo(sx - 9, sy - 12 - (i % 2) * 4);
    ctx.lineTo(sx + 5, sy + 3);
    ctx.closePath();
    ctx.fill();
  }

  // Main body hull
  const bodyGrad = ctx.createLinearGradient(0, -32, 0, 32);
  if (!isSilhouette) {
    bodyGrad.addColorStop(0, '#3f3f46');
    bodyGrad.addColorStop(0.5, '#18181b');
    bodyGrad.addColorStop(1, '#7c2d12');
  }
  ctx.fillStyle = isSilhouette ? 'rgba(18, 16, 24, 0.84)' : bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-58, 12);
  ctx.bezierCurveTo(-48, -28, 18, -36, 48, -10);
  ctx.bezierCurveTo(54, 14, 18, 32, -28, 24);
  ctx.closePath();
  ctx.fill();

  if (!isSilhouette) {
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Heated golden/magma belly plates (scutes)
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const px = -32 + i * 15;
      ctx.beginPath();
      ctx.moveTo(px - 6, 16);
      ctx.quadraticCurveTo(px, 25, px + 7, 17);
      ctx.stroke();
    }

    // Rear clawed talon leg tucked for aerial swoop
    ctx.fillStyle = '#27272a';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-24, 16);
    ctx.lineTo(-34, 42);
    ctx.lineTo(-16, 46);
    ctx.lineTo(-8, 22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // === 4. ARTICULATED NECK & FIERCE HORNED DRAGON HEAD ===
  ctx.save();
  ctx.translate(38, -6);
  ctx.rotate(headAimAngle);

  // Neck segments
  const neckGrad = ctx.createLinearGradient(-10, -18, 28, 16);
  if (!isSilhouette) {
    neckGrad.addColorStop(0, '#27272a');
    neckGrad.addColorStop(1, '#18181b');
  }
  ctx.fillStyle = isSilhouette ? 'rgba(18, 16, 24, 0.86)' : neckGrad;
  ctx.beginPath();
  ctx.moveTo(-14, -14);
  ctx.quadraticCurveTo(12, -22, 28, -12);
  ctx.lineTo(24, 14);
  ctx.quadraticCurveTo(4, 18, -16, 12);
  ctx.closePath();
  ctx.fill();

  // Head coordinates
  ctx.save();
  ctx.translate(28, -2);

  // Swept obsidian-gold horns
  ctx.fillStyle = isSilhouette ? 'rgba(28, 20, 30, 0.85)' : '#fde047';
  ctx.beginPath();
  ctx.moveTo(-2, -12);
  ctx.quadraticCurveTo(-18, -32, -38, -42);
  ctx.quadraticCurveTo(-16, -24, 8, -13);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = isSilhouette ? 'rgba(28, 20, 30, 0.85)' : '#f59e0b';
  ctx.beginPath();
  ctx.moveTo(4, -9);
  ctx.quadraticCurveTo(-10, -22, -24, -26);
  ctx.quadraticCurveTo(-6, -15, 11, -9);
  ctx.closePath();
  ctx.fill();

  // Upper armored skull & snout
  const skullGrad = ctx.createLinearGradient(-12, -18, 44, 6);
  if (!isSilhouette) {
    skullGrad.addColorStop(0, '#3f3f46');
    skullGrad.addColorStop(0.6, '#18181b');
    skullGrad.addColorStop(1, '#450a0a');
  }
  ctx.fillStyle = isSilhouette ? 'rgba(18, 16, 24, 0.9)' : skullGrad;
  ctx.beginPath();
  ctx.moveTo(-12, -14);
  ctx.lineTo(22, -15);
  ctx.lineTo(44, -6);
  ctx.lineTo(48, 3);
  ctx.lineTo(36, 6);
  ctx.lineTo(12, 4);
  ctx.lineTo(-10, 6);
  ctx.closePath();
  ctx.fill();

  if (!isSilhouette) {
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Razor upper fangs
    ctx.fillStyle = '#f8fafc';
    for (const fx of [18, 26, 34, 41]) {
      ctx.beginPath();
      ctx.moveTo(fx - 2, 4);
      ctx.lineTo(fx, 11);
      ctx.lineTo(fx + 2.5, 4);
      ctx.closePath();
      ctx.fill();
    }

    // Incandescent furnace throat glow inside open mouth
    if (jawOpen > 0.08) {
      const throat = ctx.createRadialGradient(22, 10, 2, 24, 10, 22);
      throat.addColorStop(0, '#ffffff');
      throat.addColorStop(0.45, '#fef08a');
      throat.addColorStop(1, 'rgba(234, 88, 12, 0)');
      ctx.fillStyle = throat;
      ctx.beginPath();
      ctx.arc(24, 8, 20, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Articulated Lower Jaw
  ctx.save();
  ctx.translate(4, 6);
  ctx.rotate(jawOpen * 0.55);
  ctx.fillStyle = isSilhouette ? 'rgba(18, 16, 24, 0.9)' : '#27272a';
  ctx.beginPath();
  ctx.moveTo(-6, -2);
  ctx.lineTo(36, 0);
  ctx.lineTo(32, 9);
  ctx.lineTo(-6, 10);
  ctx.closePath();
  ctx.fill();
  if (!isSilhouette) {
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Lower fangs
    ctx.fillStyle = '#f8fafc';
    for (const fx of [14, 23, 31]) {
      ctx.beginPath();
      ctx.moveTo(fx - 2, 0);
      ctx.lineTo(fx, -6);
      ctx.lineTo(fx + 2, 0);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();

  // Glowing molten eye with slit pupil
  if (!isSilhouette) {
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.ellipse(16, -6, 5.5, 3.2, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(15.5, -8.5, 1.8, 5);
  } else {
    ctx.fillStyle = 'rgba(251, 191, 36, 0.75)';
    ctx.beginPath();
    ctx.arc(16, -6, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const worldMouthOffset = {
    x: 38 + Math.cos(headAimAngle) * 58,
    y: -6 + Math.sin(headAimAngle) * 58 + 10,
  };
  ctx.restore();
  ctx.restore();

  // === 5. NEAR WING (articulated arm, thumb claw & 4 veined leather membranes) ===
  ctx.save();
  const sx = -8;
  const sy = -10;
  const elbowX = -46;
  const elbowY = -58 + shoulderFlap * 0.75;
  const wristX = -108;
  const wristY = -92 + tipFlap * 0.85;

  const wingGrad = ctx.createLinearGradient(sx, sy, wristX - 60, wristY + 40);
  if (!isSilhouette) {
    wingGrad.addColorStop(0, '#991b1b');
    wingGrad.addColorStop(0.45, '#450a0a');
    wingGrad.addColorStop(1, '#180509');
  }
  ctx.fillStyle = isSilhouette ? 'rgba(24, 16, 26, 0.78)' : wingGrad;

  const tip1X = -182;
  const tip1Y = -66 + tipFlap * 1.15;
  const tip2X = -152;
  const tip2Y = -14 + tipFlap * 0.8;
  const tip3X = -106;
  const tip3Y = 16 + shoulderFlap * 0.45;
  const tip4X = -60;
  const tip4Y = 26 + shoulderFlap * 0.25;

  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(elbowX, elbowY);
  ctx.lineTo(wristX, wristY);
  ctx.lineTo(tip1X, tip1Y);
  ctx.quadraticCurveTo((tip1X + tip2X) * 0.52, (tip1Y + tip2Y) * 0.5 - 12, tip2X, tip2Y);
  ctx.quadraticCurveTo((tip2X + tip3X) * 0.52, (tip2Y + tip3Y) * 0.5 - 10, tip3X, tip3Y);
  ctx.quadraticCurveTo((tip3X + tip4X) * 0.52, (tip3Y + tip4Y) * 0.5 - 8, tip4X, tip4Y);
  ctx.quadraticCurveTo(-30, 14, sx - 6, sy + 12);
  ctx.closePath();
  ctx.fill();

  if (!isSilhouette) {
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Articulated wing bones radiating from wrist
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(elbowX, elbowY);
    ctx.lineTo(wristX, wristY);
    ctx.lineTo(tip1X, tip1Y);
    ctx.moveTo(wristX, wristY);
    ctx.lineTo(tip2X, tip2Y);
    ctx.moveTo(wristX, wristY);
    ctx.lineTo(tip3X, tip3Y);
    ctx.moveTo(wristX, wristY);
    ctx.lineTo(tip4X, tip4Y);
    ctx.stroke();

    // Wing membrane structural veins
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.32)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(wristX * 0.65, wristY * 0.65);
    ctx.quadraticCurveTo(-132, -32 + tipFlap * 0.6, (tip1X + tip2X) * 0.5, (tip1Y + tip2Y) * 0.5);
    ctx.moveTo(wristX * 0.5, wristY * 0.5);
    ctx.quadraticCurveTo(-92, 2 + shoulderFlap * 0.3, (tip2X + tip3X) * 0.5, (tip2Y + tip3Y) * 0.5);
    ctx.stroke();

    // Wing thumb claw
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(wristX, wristY);
    ctx.lineTo(wristX + 10, wristY - 14);
    ctx.lineTo(wristX + 14, wristY - 2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  return { mouthX: worldMouthOffset.x, mouthY: worldMouthOffset.y };
}

/**
 * Ambient flying High Dragon for background skies (Arena & Lobby HQ windows).
 */
export function drawRealisticFlyingDragon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  facing: 1 | -1,
  time: number,
  flapSpeed = 5.4
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * scale, scale);
  drawDragonAnatomy(ctx, {
    time,
    flapSpeed,
    jawOpen: 0.12,
    headAimAngle: 0.08,
    isSilhouette: true,
  });
  ctx.restore();
}

/**
 * Massive animated High Dragon that swoops down from the caldera sky and breathes
 * a roaring, multi-layered Dragonfire inferno onto the defeated player during the Finisher!
 */
export function drawSwoopingDragonFinisher(
  ctx: CanvasRenderingContext2D,
  targetX: number,
  targetY: number,
  progress: number, // 0..1 across finisher duration
  time: number
): void {
  // Swoop curve from upper sky down to hover menacingly above defeated fighter
  const descend = Math.min(1, progress / 0.42);
  const ease = 1 - Math.pow(1 - descend, 3);
  const dragonX = targetX + (1 - ease) * -320 - 65;
  const dragonY = targetY - 255 + (1 - ease) * -380 + Math.sin(time * 9) * 10;

  const isBreathing = progress > 0.22 && progress < 0.94;
  const jawOpen = isBreathing ? 0.85 + Math.sin(time * 24) * 0.12 : 0.25 + descend * 0.45;
  const headAngle = Math.atan2(targetY - 40 - dragonY, targetX - dragonX);

  ctx.save();
  ctx.translate(dragonX, dragonY);
  ctx.scale(1.22, 1.22);
  const { mouthX, mouthY } = drawDragonAnatomy(ctx, {
    time,
    flapSpeed: 12.5,
    jawOpen,
    headAimAngle: headAngle * 0.55,
    isSilhouette: false,
  });
  ctx.restore();

  const worldMouthX = dragonX + mouthX * 1.22;
  const worldMouthY = dragonY + mouthY * 1.22;

  // Volumetric Multi-Layered Dragonfire Breath Cone + Scorching Inferno Pool
  if (isBreathing) {
    const breathProgress = Math.min(1, (progress - 0.22) / 0.12);
    const fireAlpha = progress > 0.8 ? (0.94 - progress) / 0.14 : 1;
    const beamEndX = worldMouthX + (targetX - worldMouthX) * breathProgress;
    const beamEndY = worldMouthY + (targetY + 8 - worldMouthY) * breathProgress;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.max(0, Math.min(1, fireAlpha));

    // Outer crimson/orange turbulent flame envelope
    const outerGrad = ctx.createLinearGradient(worldMouthX, worldMouthY, beamEndX, beamEndY);
    outerGrad.addColorStop(0, 'rgba(251, 146, 60, 0.95)');
    outerGrad.addColorStop(0.55, 'rgba(234, 88, 12, 0.8)');
    outerGrad.addColorStop(1, 'rgba(185, 28, 28, 0)');
    ctx.fillStyle = outerGrad;
    const spread = (58 + Math.sin(time * 32) * 10) * breathProgress;
    ctx.beginPath();
    ctx.moveTo(worldMouthX, worldMouthY);
    ctx.lineTo(beamEndX - spread, beamEndY + 14);
    ctx.lineTo(beamEndX + spread, beamEndY + 14);
    ctx.closePath();
    ctx.fill();

    // Inner incandescent white-gold plasma core stream
    const coreGrad = ctx.createLinearGradient(worldMouthX, worldMouthY, beamEndX, beamEndY);
    coreGrad.addColorStop(0, '#ffffff');
    coreGrad.addColorStop(0.35, '#fef08a');
    coreGrad.addColorStop(0.8, 'rgba(249, 115, 22, 0.55)');
    coreGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = coreGrad;
    const coreSpread = 24 * breathProgress;
    ctx.beginPath();
    ctx.moveTo(worldMouthX, worldMouthY);
    ctx.lineTo(beamEndX - coreSpread, beamEndY + 10);
    ctx.lineTo(beamEndX + coreSpread, beamEndY + 10);
    ctx.closePath();
    ctx.fill();

    // Swirling dragonfire shock rings along the beam
    for (let i = 0; i < 4; i++) {
      const t = ((time * 2.8 + i * 0.25) % 1) * breathProgress;
      const rx = worldMouthX + (targetX - worldMouthX) * t;
      const ry = worldMouthY + (targetY - worldMouthY) * t;
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(rx, ry, 14 + t * 34, 7 + t * 14, headAngle + Math.PI / 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Blazing Ground Inferno Pool + Rising Flame Tongues
    if (breathProgress > 0.65) {
      const pool = ctx.createRadialGradient(targetX, targetY - 12, 8, targetX, targetY - 12, 125);
      pool.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
      pool.addColorStop(0.25, 'rgba(254, 240, 138, 0.85)');
      pool.addColorStop(0.6, 'rgba(249, 115, 22, 0.55)');
      pool.addColorStop(1, 'rgba(185, 28, 28, 0)');
      ctx.fillStyle = pool;
      ctx.beginPath();
      ctx.ellipse(targetX, targetY - 10, 125, 62, 0, 0, Math.PI * 2);
      ctx.fill();

      // Dynamic rising fire plumes
      for (let i = 0; i < 7; i++) {
        const px = targetX + Math.sin(time * 14 + i * 2.1) * 52;
        const py = targetY - 18 - ((time * 140 + i * 26) % 115);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(251, 146, 60, 0.65)' : 'rgba(254, 240, 138, 0.65)';
        ctx.beginPath();
        ctx.arc(px, py, 14 - ((targetY - py) / 115) * 8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }
}

export function createRagdollFromCharacter(
  x: number,
  y: number,
  impulseX: number,
  impulseY: number
): RagdollLimb[] {
  const jitter = () => (Math.random() - 0.5) * 140;
  return [
    {
      id: 'torso',
      x,
      y: y - 55,
      vx: impulseX * 0.9,
      vy: impulseY * 0.9 - 140,
      angle: 0,
      angVel: (Math.random() > 0.5 ? 1 : -1) * (6 + Math.random() * 6),
      length: 40,
      width: 24,
    },
    {
      id: 'head',
      x,
      y: y - 92,
      vx: impulseX * 1.15 + jitter(),
      vy: impulseY * 1.1 - 220,
      angle: 0,
      angVel: (Math.random() - 0.5) * 16,
      length: 22,
      width: 22,
    },
    {
      id: 'armL',
      x: x - 10,
      y: y - 70,
      vx: impulseX * 1.05 + jitter(),
      vy: impulseY - 180,
      angle: -0.5,
      angVel: (Math.random() - 0.5) * 18,
      length: 28,
      width: 9,
    },
    {
      id: 'armR',
      x: x + 10,
      y: y - 70,
      vx: impulseX * 0.95 + jitter(),
      vy: impulseY - 160,
      angle: 0.5,
      angVel: (Math.random() - 0.5) * 18,
      length: 28,
      width: 9,
    },
    {
      id: 'legL',
      x: x - 8,
      y: y - 24,
      vx: impulseX * 0.8 + jitter(),
      vy: impulseY - 110,
      angle: 0.2,
      angVel: (Math.random() - 0.5) * 14,
      length: 34,
      width: 11,
    },
    {
      id: 'legR',
      x: x + 8,
      y: y - 24,
      vx: impulseX * 0.85 + jitter(),
      vy: impulseY - 120,
      angle: -0.2,
      angVel: (Math.random() - 0.5) * 14,
      length: 34,
      width: 11,
    },
  ];
}

export function drawRagdollLimbs(
  ctx: CanvasRenderingContext2D,
  charId: CharacterId,
  limbs: RagdollLimb[],
  burning = false,
  time = 0
): void {
  const vis = CHARACTERS[charId].visual;

  for (const limb of limbs) {
    ctx.save();
    ctx.translate(limb.x, limb.y);
    ctx.rotate(limb.angle);

    if (limb.id === 'head') {
      const hg = ctx.createRadialGradient(-3, -3, 2, 0, 0, 13);
      hg.addColorStop(0, vis.trim);
      hg.addColorStop(0.55, vis.primary);
      hg.addColorStop(1, '#090d14');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = burning ? '#f97316' : '#090d14';
      ctx.lineWidth = burning ? 2.6 : 1.8;
      ctx.stroke();

      // Visor / glowing eye slit
      ctx.fillStyle = vis.accent;
      ctx.fillRect(2, -3, 7, 2.8);
    } else {
      const lg = ctx.createLinearGradient(-limb.width / 2, -limb.length / 2, limb.width / 2, limb.length / 2);
      lg.addColorStop(0, vis.secondary);
      lg.addColorStop(0.55, vis.primary);
      lg.addColorStop(1, '#090d14');
      ctx.fillStyle = lg;
      ctx.strokeStyle = burning ? '#f97316' : vis.trim;
      ctx.lineWidth = burning ? 2.4 : 1.3;
      ctx.beginPath();
      ctx.roundRect(-limb.width / 2, -limb.length / 2, limb.width, limb.length, 4);
      ctx.fill();
      ctx.stroke();

      if (limb.id === 'torso') {
        ctx.fillStyle = vis.accent;
        ctx.beginPath();
        ctx.arc(0, -4, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (burning) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle =
        Math.sin(time * 22 + limb.x) > 0
          ? 'rgba(251, 146, 60, 0.78)'
          : 'rgba(254, 240, 138, 0.78)';
      ctx.beginPath();
      ctx.arc(0, -6, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
}
