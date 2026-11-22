import { useEffect, useRef } from 'react';
import { gameAudio } from '../game/audio';
import { CHARACTERS, LOBBY_BG_URL } from '../game/catalog';
import { drawCharacterRig, drawRealisticFlyingDragon } from '../game/characterRenderer';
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
  const pointerParallaxRef = useRef({ x: 0, y: 0, targetX: 0, targetY: 0 });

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

    const embers = Array.from({ length: 46 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.4 + Math.random() * 2.8,
      vy: 0.03 + Math.random() * 0.055,
      vx: (Math.random() - 0.5) * 0.018,
      a: 0.35 + Math.random() * 0.55,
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

    const onPointerMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      pointerParallaxRef.current.targetX = nx * 16;
      pointerParallaxRef.current.targetY = ny * 8;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      elapsed += dt;
      if (flourishRef.current > 0) {
        flourishRef.current = Math.max(0, flourishRef.current - dt);
      }

      const pxState = pointerParallaxRef.current;
      pxState.x += (pxState.targetX - pxState.x) * Math.min(1, dt * 4);
      pxState.y += (pxState.targetY - pxState.y) * Math.min(1, dt * 4);

      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      // Atmospheric background with gentle camera breathing & mouse parallax
      if (bgLoaded) {
        const panX = Math.sin(elapsed * 0.28) * 12 - pxState.x * 0.9;
        const panY = -pxState.y * 0.6;
        const scale = Math.max((w + 56) / bg.width, (h + 40) / bg.height);
        const drawW = bg.width * scale;
        const drawH = bg.height * scale;
        ctx.drawImage(bg, w / 2 - drawW / 2 + panX, h / 2 - drawH / 2 + panY, drawW, drawH);
      } else {
        ctx.fillStyle = '#0f1219';
        ctx.fillRect(0, 0, w, h);
      }

      // Realistic articulated flying dragon patrolling outside Dragon Spire HQ
      dragonX += dt * 0.045;
      if (dragonX > 1.2) dragonX = -0.2;
      const dx = dragonX * w * 0.62 - pxState.x * 0.5;
      const dy = h * 0.27 + Math.sin(elapsed * 1.5) * 14 - pxState.y * 0.4;
      drawRealisticFlyingDragon(
        ctx,
        dx,
        dy,
        Math.min(0.46, Math.max(0.28, w / 2800)),
        1,
        elapsed,
        5.2
      );

      // Atmospheric floor vignette for HUD legibility
      const scrim = ctx.createRadialGradient(
        w * 0.5,
        h * 0.54,
        h * 0.14,
        w * 0.5,
        h * 0.5,
        w * 0.72
      );
      scrim.addColorStop(0, 'rgba(10, 12, 18, 0.06)');
      scrim.addColorStop(1, 'rgba(8, 10, 15, 0.76)');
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

      // Hero centerpiece standing on carved obsidian-rune dais
      const isCompactLandscape = h < 520;
      const daisX = w * 0.5 + pxState.x * 0.35;
      const daisY = (isCompactLandscape ? h * 0.78 : h * 0.73) + pxState.y * 0.25;
      const charScale = isCompactLandscape
        ? Math.min(1.5, Math.max(1.05, (h - 90) / 260))
        : Math.min(2.15, Math.max(1.35, h / 430));
      const activeCharDef = CHARACTERS[charRef.current];

      // Pedestal floor glow + carved stone platform
      const pedGrad = ctx.createRadialGradient(daisX, daisY + 8, 10, daisX, daisY + 8, 175);
      pedGrad.addColorStop(0, `${activeCharDef.accentHex}55`);
      pedGrad.addColorStop(0.55, 'rgba(249, 115, 22, 0.18)');
      pedGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = pedGrad;
      ctx.beginPath();
      ctx.ellipse(daisX, daisY + 8, 175, 36, 0, 0, Math.PI * 2);
      ctx.fill();

      // Basalt stone pedestal disc with glowing rune rim
      const stoneGrad = ctx.createLinearGradient(daisX - 115, daisY - 4, daisX + 115, daisY + 26);
      stoneGrad.addColorStop(0, '#1e293b');
      stoneGrad.addColorStop(0.5, '#0f172a');
      stoneGrad.addColorStop(1, '#090b10');
      ctx.fillStyle = stoneGrad;
      ctx.beginPath();
      ctx.ellipse(daisX, daisY + 12, 110 * (charScale / 1.7), 18 * (charScale / 1.7), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = activeCharDef.accentHex;
      ctx.globalAlpha = 0.55 + Math.sin(elapsed * 2.5) * 0.2;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.globalAlpha = 1;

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
        windSpeed: Math.sin(elapsed * 0.9) * 1.4,
      });
      ctx.restore();

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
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
