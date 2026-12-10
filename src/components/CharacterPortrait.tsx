import { useEffect, useState } from 'react';
import { CHARACTERS } from '../game/catalog';
import { getCharacterPortrait3D } from '../game/threeThumbnailCache';
import { CharacterId } from '../game/types';

interface CharacterPortraitProps {
  charId: CharacterId;
  className?: string;
}

export function CharacterPortrait({ charId, className = 'h-16 w-16' }: CharacterPortraitProps) {
  const def = CHARACTERS[charId];
  const [portrait3D, setPortrait3D] = useState<string | null>(() =>
    def.portraitUrl ? null : getCharacterPortrait3D(charId)
  );

  useEffect(() => {
    if (!def.portraitUrl) {
      setPortrait3D(getCharacterPortrait3D(charId));
    }
  }, [charId, def.portraitUrl]);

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
    <div className={`relative overflow-hidden bg-[#080a10] ${className}`}>
      <div
        className="pointer-events-none absolute inset-0 opacity-65"
        style={{
          background: `radial-gradient(circle at 50% 38%, ${def.accentHex}55 0%, #080a10 75%)`,
        }}
      />
      {portrait3D && (
        <img
          src={portrait3D}
          alt={def.codeName}
          draggable={false}
          className="relative z-10 h-full w-full object-cover object-top"
        />
      )}
    </div>
  );
}
