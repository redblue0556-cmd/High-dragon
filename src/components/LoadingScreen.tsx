import { useEffect, useState } from 'react';
import { gameAudio } from '../game/audio';
import { CHARACTERS, LOADING_TIPS } from '../game/catalog';
import { CharacterId } from '../game/types';
import { CharacterPortrait } from './CharacterPortrait';

interface LoadingScreenProps {
  p1CharId: CharacterId;
  p2CharId: CharacterId;
  onReady: () => void;
}

export function LoadingScreen({ p1CharId, p2CharId, onReady }: LoadingScreenProps) {
  const [progress, setProgress] = useState(0);
  const [tipIndex] = useState(() => Math.floor(Math.random() * LOADING_TIPS.length));

  const p1 = CHARACTERS[p1CharId];
  const p2 = CHARACTERS[p2CharId];

  useEffect(() => {
    const start = performance.now();
    const duration = 1350;
    let raf = 0;

    const tick = (now: number) => {
      const pct = Math.min(100, ((now - start) / duration) * 100);
      setProgress(pct);
      if (pct < 100) {
        raf = requestAnimationFrame(tick);
      } else {
        gameAudio.playDragonTransition();
        onReady();
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [onReady]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between bg-[#090b10] text-slate-100">
      <div className="relative flex-1 overflow-hidden">
        <div className="absolute inset-0 grid grid-cols-2">
          <div className="relative overflow-hidden border-r border-amber-500/30">
            <CharacterPortrait
              charId={p1CharId}
              className="h-full w-full scale-105 opacity-85"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#090b10] via-black/30 to-black/45" />
            <div className="absolute bottom-3 left-5 md:bottom-8 md:left-14">
              <p className="text-[11px] font-medium tracking-wider text-amber-400 sm:text-xs">
                {p1.title} · Player 1
              </p>
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-white md:text-5xl">
                {p1.codeName}
              </h2>
            </div>
          </div>

          <div className="relative overflow-hidden">
            <CharacterPortrait
              charId={p2CharId}
              className="h-full w-full scale-105 opacity-85"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#090b10] via-black/30 to-black/45" />
            <div className="absolute bottom-3 right-5 text-right md:bottom-8 md:right-14">
              <p className="text-[11px] font-medium tracking-wider text-rose-400 sm:text-xs">
                {p2.title} · Challenger
              </p>
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-white md:text-5xl">
                {p2.codeName}
              </h2>
            </div>
          </div>
        </div>

        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full border border-amber-400/60 bg-[#0b0d13]/95 shadow-[0_0_40px_rgba(249,115,22,0.5)] md:h-20 md:w-20">
            <span className="font-display text-lg font-extrabold text-amber-400 md:text-2xl">
              VS
            </span>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-800/80 bg-[#0b0d13] px-5 py-3 md:px-14 md:py-6">
        <div className="mx-auto max-w-4xl space-y-2 md:space-y-3">
          <div className="flex items-center justify-between gap-4 text-xs md:text-sm">
            <p className="truncate text-slate-300">{LOADING_TIPS[tipIndex]}</p>
            <span className="font-mono-num shrink-0 font-bold text-amber-400">
              {Math.round(progress)}%
            </span>
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full border border-amber-500/30 bg-slate-900 p-0.5 md:h-3.5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-red-600 via-orange-500 to-amber-300 shadow-[0_0_14px_rgba(245,158,11,0.7)] transition-[width] duration-75"
              style={{ width: `${progress}%` }}
            />
          </div>

          <p className="hidden text-xs text-slate-400 md:block">
            Arena · The Volcanic Dragon&apos;s Maw
          </p>
        </div>
      </div>
    </div>
  );
}
