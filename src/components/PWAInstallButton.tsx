import { useState } from 'react';
import { Download } from 'lucide-react';
import { gameAudio } from '../game/audio';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          gameAudio.playUiClick();
          void install();
        }}
        className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-amber-500/60 bg-amber-500/15 px-2.5 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/25 sm:h-10 sm:px-3"
      >
        <Download className="h-3.5 w-3.5" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => {
            gameAudio.playUiClick();
            setShowIOSGuide(true);
          }}
          className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-amber-500/50 bg-[#0d1018]/90 px-2.5 text-xs font-semibold text-amber-300 hover:border-amber-400 sm:h-10 sm:px-3"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Install App</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
            <div className="w-full max-w-sm space-y-3 rounded-xl border border-slate-700 bg-[#10131c] p-5 shadow-2xl">
              <h3 className="font-display text-lg font-bold text-white">
                Install High Dragon on iOS
              </h3>
              <p className="text-xs leading-relaxed text-slate-300">
                1. Tap the <strong className="text-white">Share</strong> button in Safari&apos;s toolbar.
                <br />
                2. Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="min-h-[40px] w-full rounded-lg bg-amber-500 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
