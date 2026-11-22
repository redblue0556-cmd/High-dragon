import { useEffect, useRef } from 'react';
import { gameAudio } from '../game/audio';
import { LOBBY_BG_URL } from '../game/catalog';
import { drawCharacterRig } from '../game/characterRenderer';
import { CharacterId, WeaponId } from '../game/types';

interface LobbyStageCanvasProps {
  characterId: CharacterId;
  weaponId: WeaponId;
}

export function LobbyStageCanvas({ characterId, weaponId }: LobbyStageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const charRef = useRef(characterId);
  const weaponRef = useRef(weaponId);
  const flourishRef = useRef(0);

  useEffect(() => {
    charRef.current = characterId;
  }, [characterId]);

  useEffect(() => {
    weaponRef.current = weaponId;
  }, [weaponId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bg = new Image();
    bg.src = LOBBY_BG_URL;
    let bgLoaded = false;
    bg.onload = () => {
      bgLoaded = true;
    };

    const embers = Array.from({ length: 36 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.5 + Math.random() * 2.5,
      vy: 0.03 + Math.random() * 0.05,
      vx: (Math.random() - 0.5) * 0.015,
      a: 0.35 + Math.random() * 0.5,
    }));

    let dragonX = -0.15;
    let rafId = 0;
    let last = performance.now();
    let elapsed = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      elapsed += dt;
      if (flourishRef.current > 0) {
        flourishRef.current = Math.max(0, flourishRef.current - dt);
      }

      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      // Subtle atmospheric background with gentle camera breathing
      if (bgLoaded) {
        const panX = Math.sin(elapsed * 0.28) * 14;
        const scale = Math.max((w + 40) / bg.width, (h + 40) / bg.height);
        const drawW = bg.width * scale;
        const drawH = bg.height * scale;
        ctx.drawImage(bg, w / 2 - drawW / 2 + panX, h / 2 - drawH / 2, drawW, drawH);
      } else {
        ctx.fillStyle = '#0f1219';
        ctx.fillRect(0, 0, w, h);
      }

      // Flying dragon silhouette outside the arched Dragon Spire windows
      dragonX += dt * 0.045;
      if (dragonX > 1.2) dragonX = -0.2;
      const dx = dragonX * w * 0.55;
      const dy = h * 0.28 + Math.sin(elapsed * 1.5) * 14;
      const flap = Math.sin(elapsed * 4.8) * 12;
      ctx.save();
      ctx.translate(dx, dy);
      ctx.fillStyle = 'rgba(15, 12, 18, 0.55)';
      ctx.beginPath();
      ctx.moveTo(22, 0);
      ctx.lineTo(6, -3);
      ctx.lineTo(-8, -16 - flap);
      ctx.lineTo(-16, -2);
      ctx.lineTo(-36, 1);
      ctx.lineTo(-14, 5);
      ctx.lineTo(-4, 15 + flap * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Atmospheric floor vignette for HUD legibility
      const scrim = ctx.createRadialGradient(w * 0.5, h * 0.54, h * 0.14, w * 0.5, h * 0.5, w * 0.72);
      scrim.addColorStop(0, 'rgba(10, 12, 18, 0.08)');
      scrim.addColorStop(1, 'rgba(8, 10, 15, 0.72)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, w, h);

      // Drifting embers across Dragon Spire HQ
      for (const e of embers) {
        e.y -= e.vy * dt;
        e.x += e.vx * dt;
        if (e.y < -0.05) {
          e.y = 1.05;
          e.x = Math.random();
        }
        ctx.fillStyle = `rgba(251, 146, 60, ${e.a})`;
        ctx.beginPath();
        ctx.arc(e.x * w, e.y * h, e.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hero centerpiece standing on the stone dais in the center
      const isCompactLandscape = h < 520;
      const daisX = w * 0.5;
      const daisY = isCompactLandscape ? h * 0.77 : h * 0.72;
      const charScale = isCompactLandscape
        ? Math.min(1.5, Math.max(1.05, (h - 90) / 260))
        : Math.min(2.15, Math.max(1.35, h / 430));

      // Pedestal floor glow
      const pedGrad = ctx.createRadialGradient(daisX, daisY + 8, 10, daisX, daisY + 8, 150);
      pedGrad.addColorStop(0, 'rgba(249, 115, 22, 0.28)');
      pedGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = pedGrad;
      ctx.beginPath();
      ctx.ellipse(daisX, daisY + 8, 150, 32, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(daisX, daisY);
      ctx.scale(charScale, charScale);
      drawCharacterRig(ctx, charRef.current, {
        x: 0,
        y: 0,
        facing: 1,
        aimAngleRad: 0.25,
        aimPull: 0,
        throwSwing: 0,
        hitFlash: 0,
        flourishTimer: flourishRef.current,
        time: elapsed,
        weaponId: weaponRef.current,
        hpRatio: 1,
      });
      ctx.restore();

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  const handleStageClick = () => {
    flourishRef.current = 0.65;
    gameAudio.playBladeClink();
  };

  return (
    <canvas
      ref={canvasRef}
      onClick={handleStageClick}
      aria-label="Interactive Dragon Spire HQ character stage"
      className="fixed inset-0 h-full w-full cursor-pointer"
    />
  );
}
