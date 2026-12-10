export function isMobilePortraitViewport(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const isTouchLike =
    window.matchMedia?.('(pointer: coarse)')?.matches ||
    'ontouchstart' in window ||
    w <= 960;
  return h > w && w <= 960 && isTouchLike;
}

export function getStageDimensions(mountEl: HTMLElement): { width: number; height: number } {
  const w = Math.max(1, mountEl.clientWidth || window.innerWidth);
  const h = Math.max(1, mountEl.clientHeight || window.innerHeight);
  return { width: w, height: h };
}

/**
 * Converts browser clientX/clientY into mountEl local pixels,
 * accurately un-rotating CSS 90deg auto-landscape transforms when active.
 */
export function getStagePointerCoords(
  mountEl: HTMLElement,
  clientX: number,
  clientY: number
): { x: number; y: number } {
  const rect = mountEl.getBoundingClientRect();
  const autoRotated = Boolean(mountEl.closest('[data-auto-landscape="1"]'));
  if (autoRotated) {
    // Container is rotated +90deg clockwise anchored at (top:0, left:100vw)
    return {
      x: clientY - rect.top,
      y: rect.right - clientX,
    };
  }
  return {
    x: clientX - rect.left,
    y: clientY - rect.top,
  };
}
