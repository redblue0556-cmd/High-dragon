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
      ctx.fillStyle = '#334155';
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
      grad.addColorStop(0, '#cbd5e1');
      grad.addColorStop(0.5, '#f8fafc');
      grad.addColorStop(1, '#94a3b8');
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
      ctx.fillStyle = '#10b981';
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
      ctx.fillStyle = '#1e1b4b';
      ctx.fill();
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 2;
      ctx.stroke();
      break;
    }
    case 'plasma_grenade': {
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fillStyle = '#1e293b';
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
      ctx.fillStyle = '#475569';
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
    // === +20 NEW WEAPON DESIGNS ===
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
      // Prongs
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

  // Ground shadow
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 24 * vis.bulk, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Killer Aura (when victor executes finisher!)
  if (pose.killerAura && pose.killerAura > 0.05) {
    ctx.save();
    const auraAlpha = Math.min(1, pose.killerAura);
    const pulse = 1 + Math.sin(time * 12) * 0.14;
    // Ground rune ring
    ctx.strokeStyle = vis.accent;
    ctx.globalAlpha = auraAlpha * 0.85;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, 42 * pulse, 12 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Rising executioner energy pillar
    const pillar = ctx.createLinearGradient(0, 10, 0, -155);
    pillar.addColorStop(0, vis.accent);
    pillar.addColorStop(0.6, `${vis.accent}66`);
    pillar.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = pillar;
    ctx.globalAlpha = auraAlpha * 0.45;
    ctx.beginPath();
    ctx.moveTo(-34 * pulse, 5);
    ctx.lineTo(-18, -155);
    ctx.lineTo(18, -155);
    ctx.lineTo(34 * pulse, 5);
    ctx.closePath();
    ctx.fill();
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

  // Cloaks / Wings / Ribbons behind body
  if (vis.cloakStyle !== 'none') {
    const sway = Math.sin(time * 4.5) * 6 - aimPull * 12;
    ctx.save();
    if (vis.cloakStyle === 'wings' || vis.cloakStyle === 'void_wings') {
      const wingColor = vis.cloakStyle === 'wings' ? '#f8fafc' : '#3b0764';
      const edgeColor = vis.cloakStyle === 'wings' ? '#fbbf24' : '#e879f9';
      const flap = Math.sin(time * 4) * 6;
      ctx.fillStyle = wingColor;
      ctx.strokeStyle = edgeColor;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-6, -78 + breathe);
      ctx.quadraticCurveTo(-48, -104 + flap, -52, -46 + flap);
      ctx.quadraticCurveTo(-26, -42, -8, -58);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (vis.cloakStyle === 'astral') {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(-4, -68 + breathe, 32, -Math.PI * 0.85, Math.PI * 0.65);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-6, -84 + breathe);
      ctx.quadraticCurveTo(-28 + sway * 0.4, -42, -34 + sway, -6);
      ctx.lineTo(-10 + sway * 0.3, -10);
      ctx.closePath();
      ctx.fillStyle =
        vis.cloakStyle === 'ice'
          ? '#083344'
          : vis.cloakStyle === 'shadow'
            ? '#09090b'
            : vis.cloakStyle === 'ribbons'
              ? '#be123c'
              : '#450a0a';
      ctx.fill();
      ctx.strokeStyle = vis.trim;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Legs
  const drawLeg = (hipX: number, kneeX: number, footX: number, footY: number, shade: string) => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = shade;
    ctx.lineWidth = 11 * bulk;
    ctx.beginPath();
    ctx.moveTo(hipX, -42 + breathe * 0.5);
    ctx.lineTo(kneeX, -21);
    ctx.stroke();
    ctx.lineWidth = 9.5 * bulk;
    ctx.beginPath();
    ctx.moveTo(kneeX, -21);
    ctx.lineTo(footX, footY);
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(footX - 6, footY - 4, 17, 7, 3);
    ctx.fill();
  };

  drawLeg(-5, -13, -18, 0, '#0f172a');
  drawLeg(6, 15, 16, 0, vis.secondary);

  // Torso & Head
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

  // Torso body
  ctx.beginPath();
  ctx.moveTo(-12 * bulk, 2);
  ctx.lineTo(-15 * bulk, -42);
  ctx.lineTo(15 * bulk, -42);
  ctx.lineTo(12 * bulk, 2);
  ctx.closePath();
  ctx.fillStyle = vis.primary;
  ctx.fill();
  ctx.strokeStyle = '#090d14';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Chest trim / Core emblem
  ctx.fillStyle = vis.secondary;
  ctx.fillRect(-10 * bulk, -37, 20 * bulk, 22);
  ctx.fillStyle = vis.accent;
  ctx.beginPath();
  ctx.arc(3, -27, 3.6, 0, Math.PI * 2);
  ctx.fill();

  // Head + Unique Headgear across all 15 characters
  ctx.save();
  ctx.translate(2, -55);
  ctx.rotate(-leanBack * 0.45);
  drawHeadgear(ctx, vis.headgear, vis.skin, vis.primary, vis.accent, vis.trim);
  ctx.restore();

  // Throwing Arm & Weapon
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

  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(27, -4, 5.5, 0, Math.PI * 2);
  ctx.fill();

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
    for (let i = 0; i < 6; i++) {
      const fx = Math.sin(time * 18 + i * 1.3) * 16;
      const fy = -20 - ((time * 90 + i * 18) % 85);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(249, 115, 22, 0.85)' : 'rgba(254, 240, 138, 0.85)';
      ctx.beginPath();
      ctx.arc(fx, fy, 10 + Math.sin(time * 12 + i) * 4, 0, Math.PI * 2);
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
  // Base head
  ctx.fillStyle = skin;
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
      ctx.fillRect(4, -4, 5, 2.5);
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.arc(-1, -1, 14, Math.PI * 0.78, Math.PI * 2.08);
      ctx.lineTo(13, -5);
      ctx.lineTo(-13, 4);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'exosuit_visor':
    case 'golem_crest': {
      ctx.fillStyle = primary;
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
      ctx.lineTo(-15, -27);
      ctx.lineTo(-1, -14);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(4, -12);
      ctx.lineTo(13, -26);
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
 * Massive animated High Dragon that swoops down from the caldera sky and breathes
 * a roaring cone of Dragonfire onto the defeated player during the Finisher!
 */
export function drawSwoopingDragonFinisher(
  ctx: CanvasRenderingContext2D,
  targetX: number,
  targetY: number,
  progress: number, // 0..1 across finisher duration
  time: number
): void {
  // Swoop curve from upper-center sky down to hover above defeated fighter
  const descend = Math.min(1, progress / 0.42);
  const ease = 1 - Math.pow(1 - descend, 3);
  const dragonX = targetX + (1 - ease) * -280;
  const dragonY = targetY - 240 + (1 - ease) * -360 + Math.sin(time * 9) * 10;
  const wingFlap = Math.sin(time * 16) * 48;

  ctx.save();
  ctx.translate(dragonX, dragonY);

  // Giant Back Wing
  ctx.fillStyle = '#450a0a';
  ctx.strokeStyle = '#f97316';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-20, -10);
  ctx.quadraticCurveTo(-90, -120 + wingFlap, -165, -45 + wingFlap);
  ctx.quadraticCurveTo(-95, -25, -40, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Dragon Torso & Tail
  ctx.fillStyle = '#18181b';
  ctx.beginPath();
  ctx.ellipse(-25, 0, 58, 24, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Muscular Neck & Horned Dragon Head aimed toward target
  const headAngle = Math.atan2(targetY - 50 - dragonY, targetX - dragonX);
  ctx.save();
  ctx.translate(22, 6);
  ctx.rotate(headAngle * 0.45);

  ctx.fillStyle = '#27272a';
  ctx.beginPath();
  ctx.moveTo(-10, -14);
  ctx.lineTo(36, -12);
  ctx.lineTo(48, 2);
  ctx.lineTo(24, 16);
  ctx.lineTo(-10, 12);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Horns
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.moveTo(8, -12);
  ctx.lineTo(-12, -38);
  ctx.lineTo(18, -14);
  ctx.fill();

  // Glowing molten eye
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(24, -4, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Open roaring jaw
  ctx.fillStyle = '#7f1d1d';
  ctx.beginPath();
  ctx.moveTo(20, 6);
  ctx.lineTo(44, 14);
  ctx.lineTo(20, 18);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Front Wing
  ctx.fillStyle = '#7f1d1d';
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-10, 2);
  ctx.quadraticCurveTo(-55, -135 - wingFlap, -140, -70 - wingFlap);
  ctx.quadraticCurveTo(-70, -15, -22, 16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();

  // Incinerating Dragonfire Breath Beam (active after descent reaches ~0.25)
  if (progress > 0.24 && progress < 0.92) {
    const mouthX = dragonX + 52;
    const mouthY = dragonY + 18;
    const fireAlpha = progress > 0.78 ? (0.92 - progress) / 0.14 : 1;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, fireAlpha));
    const grad = ctx.createLinearGradient(mouthX, mouthY, targetX, targetY);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.25, '#fef08a');
    grad.addColorStop(0.6, '#f97316');
    grad.addColorStop(1, 'rgba(220, 38, 38, 0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(mouthX, mouthY);
    ctx.lineTo(targetX - 54, targetY + 18);
    ctx.lineTo(targetX + 58, targetY + 18);
    ctx.closePath();
    ctx.fill();

    // Ground inferno pool under victim
    const pool = ctx.createRadialGradient(targetX, targetY - 10, 8, targetX, targetY - 10, 95);
    pool.addColorStop(0, 'rgba(254, 240, 138, 0.9)');
    pool.addColorStop(0.45, 'rgba(249, 115, 22, 0.7)');
    pool.addColorStop(1, 'rgba(185, 28, 28, 0)');
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.ellipse(targetX, targetY - 10, 95, 50, 0, 0, Math.PI * 2);
    ctx.fill();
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
    ctx.fillStyle = limb.id === 'head' ? vis.accent : vis.primary;
    ctx.strokeStyle = burning ? '#f97316' : '#090d14';
    ctx.lineWidth = burning ? 2.8 : 2;

    if (limb.id === 'head') {
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.roundRect(-limb.width / 2, -limb.length / 2, limb.width, limb.length, 4);
      ctx.fill();
      ctx.stroke();
    }

    if (burning) {
      ctx.fillStyle = Math.sin(time * 22 + limb.x) > 0 ? 'rgba(251, 146, 60, 0.7)' : 'rgba(254, 240, 138, 0.7)';
      ctx.beginPath();
      ctx.arc(0, -6, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
