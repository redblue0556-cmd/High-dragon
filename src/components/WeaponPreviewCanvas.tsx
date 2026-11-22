import { useEffect, useRef } from 'react';
import { WEAPONS } from '../game/catalog';
import { drawWeaponSprite } from '../game/characterRenderer';
import { WeaponId } from '../game/types';

interface WeaponPreviewCanvasProps {
  weaponId: WeaponId;
  size?: number;
}

export function WeaponPreviewCanvas({ weaponId, size = 68 }: WeaponPreviewCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const def = WEAPONS[weaponId];
    let rafId = 0;
    const start = performance.now();

    const render = (now: number) => {
      const t = (now - start) / 1000;
      ctx.clearRect(0, 0, size, size);

      // Subtle glowing forge pedestal backdrop
      const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size * 0.48);
      grad.addColorStop(0, def.trailColor.replace(/[\d.]+\)$/, '0.35)'));
      grad.addColorStop(1, 'rgba(15, 18, 28, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      const angle = def.spinRate > 8 ? t * 2.2 : -0.45 + Math.sin(t * 2) * 0.12;
      drawWeaponSprite(ctx, weaponId, size / 2, size / 2, angle, size / 58, t);
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [weaponId, size]);

  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-lg border border-slate-700/80 bg-[#0b0d14]"
      style={{ width: size, height: size }}
    >
      <canvas ref={canvasRef} style={{ width: size, height: size }} aria-hidden="true" />
    </div>
  );
}
