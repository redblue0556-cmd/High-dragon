import { useEffect, useState } from 'react';
import { isMobilePortraitViewport } from '../game/viewport';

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

export async function tryLockLandscapeOnly(): Promise<void> {
  try {
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (orientation: 'landscape' | 'landscape-primary') => Promise<void>;
    };
    if (orientation?.lock) {
      await orientation.lock('landscape');
    }
  } catch {
    // Ignored — CSS auto-landscape rotation handles portrait viewports seamlessly
  }
}

export function useAutoLandscape(): {
  isAutoLandscape: boolean;
  vpWidth: number;
  vpHeight: number;
} {
  const [state, setState] = useState(() => ({
    isAutoLandscape: isMobilePortraitViewport(),
    vpWidth: typeof window !== 'undefined' ? window.innerWidth : 1280,
    vpHeight: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));

  useEffect(() => {
    tryLockLandscapeOnly();

    const update = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const auto = isMobilePortraitViewport();
      setState((prev) => {
        if (prev.isAutoLandscape === auto && prev.vpWidth === w && prev.vpHeight === h) {
          return prev;
        }
        return { isAutoLandscape: auto, vpWidth: w, vpHeight: h };
      });
    };

    const onFirstTouch = () => {
      if (isMobilePortraitViewport()) {
        requestLandscapeFullscreen();
      } else {
        tryLockLandscapeOnly();
      }
      window.removeEventListener('pointerdown', onFirstTouch);
    };

    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    window.addEventListener('pointerdown', onFirstTouch, { passive: true });
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      window.removeEventListener('pointerdown', onFirstTouch);
    };
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
    });
    return () => cancelAnimationFrame(id);
  }, [state.isAutoLandscape, state.vpWidth, state.vpHeight]);

  return state;
}

export function RotatePrompt() {
  // Game automatically enters landscape orientation via useAutoLandscape + native lock
  return null;
}
