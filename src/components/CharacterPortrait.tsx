import { useEffect, useRef } from 'react';
import { CHARACTERS } from '../game/catalog';
import { drawCharacterRig } from '../game/characterRenderer';
import { CharacterId } from '../game/types';

interface CharacterPortraitProps {
  charId: CharacterId;
  className?: string;
}

export function CharacterPortrait({ charId, className = 'h-16 w-16' }: CharacterPortraitProps) {
  const def = CHARACTERS[charId];
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (def.portraitUrl) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 240;
    const h = 240;
    canvas.width = w;
    canvas.height = h;
    ctx.clearRect(0, 0, w, h);

    // Dramatic dark studio backdrop with character elemental rim glow
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.42, 8, w * 0.5, h * 0.5, w * 0.72);
    bg.addColorStop(0, `${def.accentHex}66`);
    bg.addColorStop(0.55, `${def.secondaryHex}22`);
    bg.addColorStop(1, '#080a10');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle atmospheric diagonal rim light shaft
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const shaft = ctx.createLinearGradient(0, 0, w, h);
    shaft.addColorStop(0, `${def.accentHex}30`);
    shaft.addColorStop(0.5, 'rgba(255,255,255,0.03)');
    shaft.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shaft;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w * 0.65, 0);
    ctx.lineTo(w, h * 0.65);
    ctx.lineTo(0, h * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(w * 0.48, h * 1.46);
    ctx.scale(2.82, 2.82);
    drawCharacterRig(ctx, charId, {
      x: 0,
      y: 0,
      facing: 1,
      aimAngleRad: 0.28,
      aimPull: 0,
      throwSwing: 0,
      hitFlash: 0,
      flourishTimer: 0,
      time: 0.45,
      weaponId: def.signatureWeaponId,
      hpRatio: 1,
    });
    ctx.restore();

    // Crisp bottom contrast vignette
    const vig = ctx.createLinearGradient(0, h * 0.65, 0, h);
    vig.addColorStop(0, 'rgba(8, 10, 16, 0)');
    vig.addColorStop(1, 'rgba(8, 10, 16, 0.72)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }, [charId, def]);

  if (def.portraitUrl) {
    return (
      <img
        src={def.portraitUrl}
        alt={def.codeName}
        referrerPolicy="no-referrer"
        className={`bg-slate-900 object-cover object-top ${className}`}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-label={def.codeName}
      className={`bg-[#080a10] object-cover ${className}`}
    />
  );
}
