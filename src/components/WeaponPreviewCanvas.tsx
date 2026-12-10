import { useEffect, useState } from 'react';
import { WEAPONS } from '../game/catalog';
import { getWeaponThumbnail3D } from '../game/threeThumbnailCache';
import { WeaponId } from '../game/types';

interface WeaponPreviewCanvasProps {
  weaponId: WeaponId;
  size?: number;
}

export function WeaponPreviewCanvas({ weaponId, size = 68 }: WeaponPreviewCanvasProps) {
  const [thumbUrl, setThumbUrl] = useState<string | null>(() => getWeaponThumbnail3D(weaponId));
  const def = WEAPONS[weaponId];

  useEffect(() => {
    setThumbUrl(getWeaponThumbnail3D(weaponId));
  }, [weaponId]);

  return (
    <div
      className="relative flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-700/80 bg-[#0b0d14]"
      style={{ width: size, height: size }}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          background: `radial-gradient(circle at 50% 45%, ${def.coreColor}44 0%, transparent 72%)`,
        }}
      />
      {thumbUrl ? (
        <img
          src={thumbUrl}
          alt={def.name}
          className="relative z-10 h-full w-full object-contain"
          draggable={false}
        />
      ) : (
        <span
          className="relative z-10 h-4 w-4 rounded-full"
          style={{ backgroundColor: def.coreColor }}
        />
      )}
    </div>
  );
}
