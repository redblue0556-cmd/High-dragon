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

    const w = 140;
    const h = 140;
    canvas.width = w;
    canvas.height = h;
    ctx.clearRect(0, 0, w, h);

    const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 6, w * 0.5, h * 0.5, w * 0.65);
    bg.addColorStop(0, `${def.accentHex}55`);
    bg.addColorStop(1, '#090b10');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w * 0.48, h * 1.48);
    ctx.scale(1.68, 1.68);
    drawCharacterRig(ctx, charId, {
      x: 0,
      y: 0,
      facing: 1,
      aimAngleRad: 0.25,
      aimPull: 0,
      throwSwing: 0,
      hitFlash: 0,
      flourishTimer: 0,
      time: 0.4,
      weaponId: def.signatureWeaponId,
      hpRatio: 1,
    });
    ctx.restore();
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
      className={`bg-[#090b10] object-cover ${className}`}
    />
  );
}
