import { useEffect, useState } from 'react';
import { Maximize2, Smartphone } from 'lucide-react';

export async function requestLandscapeFullscreen(): Promise<void> {
  try {
    const docEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };
    if (!document.fullscreenElement) {
      if (docEl.requestFullscreen) {
        await docEl.requestFullscreen();
      } else if (docEl.webkitRequestFullscreen) {
        await docEl.webkitRequestFullscreen();
      }
    }
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (orientation: 'landscape' | 'landscape-primary') => Promise<void>;
    };
    if (orientation?.lock) {
      await orientation.lock('landscape');
    }
  } catch {
    // Some mobile browsers (e.g. iOS Safari) disallow orientation.lock outside standalone PWA
  }
}

export function RotatePrompt() {
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const check = () => {
      const portrait = window.innerHeight > window.innerWidth;
      const mobileSized = window.innerWidth <= 900;
      setIsPortraitMobile(portrait && mobileSized);
      if (!portrait) {
        setDismissed(false);
      }
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  if (!isPortraitMobile || dismissed) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-[#090b10]/95 p-6 text-center"
      role="dialog"
      aria-modal="true"
      aria-label="Rotate device to landscape mode"
    >
      <div className="max-w-xs space-y-5 rounded-xl border border-amber-500/40 bg-[#111520] p-6 shadow-2xl">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border border-amber-500/30 bg-amber-950/30">
          <Smartphone className="animate-rotate-hint h-10 w-10 text-amber-400" />
        </div>

        <div className="space-y-2">
          <h2 className="font-display text-xl font-bold text-white">
            Landscape Mode Recommended
          </h2>
          <p className="text-sm leading-relaxed text-slate-300">
            Putar HP kamu ke posisi horizontal (landscape) untuk pengalaman duel penuh di Volcanic Dragon&apos;s Maw.
          </p>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => {
              requestLandscapeFullscreen();
            }}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400"
          >
            <Maximize2 className="h-4 w-4" />
            <span>Lock Landscape &amp; Fullscreen</span>
          </button>

          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="min-h-[40px] w-full rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            Continue Anyway
          </button>
        </div>
      </div>
    </div>
  );
}
