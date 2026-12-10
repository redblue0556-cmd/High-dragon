import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

let cachedIsSoftwareGl: boolean | null = null;

export function detectSoftwareWebGl(): boolean {
  if (cachedIsSoftwareGl !== null) return cachedIsSoftwareGl;
  if (typeof document === 'undefined') {
    cachedIsSoftwareGl = false;
    return false;
  }
  try {
    const probeCanvas = document.createElement('canvas');
    const gl =
      (probeCanvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (probeCanvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) {
      cachedIsSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedIsSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedIsSoftwareGl;
  } catch {
    cachedIsSoftwareGl = true;
    return true;
  }
}

export interface StudioRendererBundle {
  renderer: THREE.WebGLRenderer;
  isSoftwareGl: boolean;
  envTexture: THREE.Texture;
  dispose: () => void;
}

export function computeUltraHdDpr(
  width: number,
  height: number,
  isSoftwareGl: boolean
): number {
  if (isSoftwareGl) return 1;
  const rawDpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const maxPixels = 3840 * 2160; // 4K Ultra-HD pixel ceiling for smooth 60fps
  const area = Math.max(1, width * height);
  const maxByArea = Math.sqrt(maxPixels / area);
  return Math.max(1, Math.min(rawDpr, maxByArea));
}

export function createStudioRenderer(
  mountEl: HTMLElement,
  opts?: { alpha?: boolean; exposure?: number; shadows?: boolean }
): StudioRendererBundle {
  const isSoftwareGl = detectSoftwareWebGl();
  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    alpha: opts?.alpha ?? false,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = opts?.exposure ?? 1.06;

  const w = Math.max(1, mountEl.clientWidth || window.innerWidth);
  const h = Math.max(1, mountEl.clientHeight || window.innerHeight);
  renderer.setPixelRatio(computeUltraHdDpr(w, h, isSoftwareGl));
  renderer.shadowMap.enabled = (opts?.shadows ?? true) && !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setSize(w, h);
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  mountEl.innerHTML = '';
  mountEl.appendChild(renderer.domElement);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envTexture = pmrem.fromScene(roomEnv, 0.04).texture;
  roomEnv.dispose();
  pmrem.dispose();

  return {
    renderer,
    isSoftwareGl,
    envTexture,
    dispose: () => {
      envTexture.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mountEl) {
        mountEl.removeChild(renderer.domElement);
      }
    },
  };
}

export function afterSoftwareDraw(renderer: THREE.WebGLRenderer, cb: () => void): number {
  try {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          window.setTimeout(cb, 80);
        }
      };
      return window.setTimeout(poll, 5);
    }
  } catch {
    // Fallback if fenceSync unavailable
  }
  return window.setTimeout(cb, 80);
}

// Procedural PBR Textures (Cached once, 100% zero 404s)
interface TextureCache {
  basaltColor?: THREE.CanvasTexture;
  basaltBump?: THREE.CanvasTexture;
  sandstoneColor?: THREE.CanvasTexture;
  sandstoneBump?: THREE.CanvasTexture;
  glacialColor?: THREE.CanvasTexture;
  glacialBump?: THREE.CanvasTexture;
  woodColor?: THREE.CanvasTexture;
  woodBump?: THREE.CanvasTexture;
  magmaColor?: THREE.CanvasTexture;
  metalColor?: THREE.CanvasTexture;
  contactShadow?: THREE.CanvasTexture;
  runeCircle?: THREE.CanvasTexture;
  particleGlow?: THREE.CanvasTexture;
  dragonScaleColor?: THREE.CanvasTexture;
  dragonScaleBump?: THREE.CanvasTexture;
  dragonMist?: THREE.CanvasTexture;
}

const texCache: TextureCache = {};

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export function getBasaltTextures(anisotropy = 8): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  if (!texCache.basaltColor || !texCache.basaltBump) {
    const [cCol, ctxC] = makeCanvas(512);
    const [cBmp, ctxB] = makeCanvas(512);

    ctxC.fillStyle = '#252934';
    ctxC.fillRect(0, 0, 512, 512);
    ctxB.fillStyle = '#808080';
    ctxB.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 650; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const r = 6 + Math.random() * 28;
      const v = Math.floor(26 + Math.random() * 36);
      ctxC.fillStyle = `rgb(${v}, ${v + 3}, ${v + 10})`;
      ctxC.beginPath();
      ctxC.arc(x, y, r, 0, Math.PI * 2);
      ctxC.fill();

      const bv = Math.floor(70 + Math.random() * 115);
      ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
      ctxB.beginPath();
      ctxB.arc(x, y, r * 0.85, 0, Math.PI * 2);
      ctxB.fill();
    }

    // Volcanic ember fissures
    ctxC.strokeStyle = 'rgba(249, 115, 22, 0.25)';
    ctxC.lineWidth = 2.2;
    ctxB.strokeStyle = '#202020';
    ctxB.lineWidth = 3;
    for (let i = 0; i < 24; i++) {
      let cx = Math.random() * 512;
      let cy = Math.random() * 512;
      ctxC.beginPath();
      ctxB.beginPath();
      ctxC.moveTo(cx, cy);
      ctxB.moveTo(cx, cy);
      for (let s = 0; s < 5; s++) {
        cx += (Math.random() - 0.5) * 84;
        cy += (Math.random() - 0.5) * 84;
        ctxC.lineTo(cx, cy);
        ctxB.lineTo(cx, cy);
      }
      ctxC.stroke();
      ctxB.stroke();
    }

    const map = new THREE.CanvasTexture(cCol);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(3, 3);
    map.anisotropy = anisotropy;

    const bump = new THREE.CanvasTexture(cBmp);
    bump.colorSpace = THREE.NoColorSpace;
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
    bump.repeat.set(3, 3);
    bump.anisotropy = anisotropy;

    texCache.basaltColor = map;
    texCache.basaltBump = bump;
  }
  return { map: texCache.basaltColor, bumpMap: texCache.basaltBump };
}

export function getSandstoneTextures(anisotropy = 8): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  if (!texCache.sandstoneColor || !texCache.sandstoneBump) {
    const [cCol, ctxC] = makeCanvas(512);
    const [cBmp, ctxB] = makeCanvas(512);

    ctxC.fillStyle = '#c27a38';
    ctxC.fillRect(0, 0, 512, 512);
    ctxB.fillStyle = '#888888';
    ctxB.fillRect(0, 0, 512, 512);

    // Sedimentary desert canyon strata bands
    for (let y = 0; y < 512; y += 6) {
      const wave = Math.sin(y * 0.045) * 18 + Math.cos(y * 0.13) * 9;
      const r = Math.min(255, Math.max(120, Math.floor(194 + wave)));
      const g = Math.min(255, Math.max(80, Math.floor(126 + wave * 0.72)));
      const b = Math.min(255, Math.max(35, Math.floor(62 + wave * 0.35)));
      ctxC.fillStyle = `rgb(${r},${g},${b})`;
      ctxC.fillRect(0, y, 512, 6);

      const bv = Math.min(240, Math.max(40, Math.floor(128 + wave * 2.2)));
      ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
      ctxB.fillRect(0, y, 512, 6);
    }

    // Wind-carved grit & warm mineral flecks
    for (let i = 0; i < 650; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const w = 6 + Math.random() * 34;
      const h = 2 + Math.random() * 5;
      ctxC.fillStyle = Math.random() > 0.5 ? 'rgba(254, 243, 199, 0.16)' : 'rgba(120, 53, 15, 0.22)';
      ctxC.fillRect(x, y, w, h);
    }

    const map = new THREE.CanvasTexture(cCol);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(3, 3);
    map.anisotropy = anisotropy;

    const bump = new THREE.CanvasTexture(cBmp);
    bump.colorSpace = THREE.NoColorSpace;
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
    bump.repeat.set(3, 3);
    bump.anisotropy = anisotropy;

    texCache.sandstoneColor = map;
    texCache.sandstoneBump = bump;
  }
  return { map: texCache.sandstoneColor, bumpMap: texCache.sandstoneBump };
}

export function getGlacialIceTextures(anisotropy = 8): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  if (!texCache.glacialColor || !texCache.glacialBump) {
    const [cCol, ctxC] = makeCanvas(512);
    const [cBmp, ctxB] = makeCanvas(512);

    ctxC.fillStyle = '#a5d8f3';
    ctxC.fillRect(0, 0, 512, 512);
    ctxB.fillStyle = '#909090';
    ctxB.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 480; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const r = 8 + Math.random() * 36;
      const light = Math.floor(175 + Math.random() * 68);
      ctxC.fillStyle = `rgba(${light - 24}, ${light}, 250, 0.45)`;
      ctxC.beginPath();
      ctxC.arc(x, y, r, 0, Math.PI * 2);
      ctxC.fill();

      const bv = Math.floor(95 + Math.random() * 110);
      ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
      ctxB.beginPath();
      ctxB.arc(x, y, r * 0.8, 0, Math.PI * 2);
      ctxB.fill();
    }

    // Sharp crystalline fracture lines
    ctxC.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctxC.lineWidth = 1.8;
    ctxB.strokeStyle = '#303030';
    ctxB.lineWidth = 2.4;
    for (let i = 0; i < 28; i++) {
      let cx = Math.random() * 512;
      let cy = Math.random() * 512;
      ctxC.beginPath();
      ctxB.beginPath();
      ctxC.moveTo(cx, cy);
      ctxB.moveTo(cx, cy);
      for (let s = 0; s < 4; s++) {
        cx += (Math.random() - 0.5) * 90;
        cy += (Math.random() - 0.5) * 90;
        ctxC.lineTo(cx, cy);
        ctxB.lineTo(cx, cy);
      }
      ctxC.stroke();
      ctxB.stroke();
    }

    const map = new THREE.CanvasTexture(cCol);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(3, 3);
    map.anisotropy = anisotropy;

    const bump = new THREE.CanvasTexture(cBmp);
    bump.colorSpace = THREE.NoColorSpace;
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
    bump.repeat.set(3, 3);
    bump.anisotropy = anisotropy;

    texCache.glacialColor = map;
    texCache.glacialBump = bump;
  }
  return { map: texCache.glacialColor, bumpMap: texCache.glacialBump };
}

export function getWoodBridgeTextures(anisotropy = 8): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  if (!texCache.woodColor || !texCache.woodBump) {
    const [cCol, ctxC] = makeCanvas(512);
    const [cBmp, ctxB] = makeCanvas(512);

    ctxC.fillStyle = '#4e3222';
    ctxC.fillRect(0, 0, 512, 512);
    ctxB.fillStyle = '#909090';
    ctxB.fillRect(0, 0, 512, 512);

    for (let y = 0; y < 512; y += 4) {
      const shade = 54 + Math.floor(Math.sin(y * 0.08) * 14 + Math.random() * 14);
      ctxC.fillStyle = `rgb(${shade + 24}, ${shade}, ${Math.max(14, shade - 16)})`;
      ctxC.fillRect(0, y, 512, 4);
      const b = 100 + Math.floor(Math.sin(y * 0.14) * 35);
      ctxB.fillStyle = `rgb(${b},${b},${b})`;
      ctxB.fillRect(0, y, 512, 4);
    }

    ctxC.fillStyle = 'rgba(15, 10, 8, 0.35)';
    ctxC.fillRect(0, 0, 512, 34);
    ctxC.fillRect(0, 478, 512, 34);

    const map = new THREE.CanvasTexture(cCol);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = anisotropy;

    const bump = new THREE.CanvasTexture(cBmp);
    bump.colorSpace = THREE.NoColorSpace;
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
    bump.anisotropy = anisotropy;

    texCache.woodColor = map;
    texCache.woodBump = bump;
  }
  return { map: texCache.woodColor, bumpMap: texCache.woodBump };
}

export function getMagmaTexture(anisotropy = 4): THREE.CanvasTexture {
  if (!texCache.magmaColor) {
    const [c, ctx] = makeCanvas(512);
    // Deep cooled volcanic basalt crust base
    ctx.fillStyle = '#180907';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle dark ember thermal glow pockets
    for (let i = 0; i < 65; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const r = 24 + Math.random() * 54;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, 'rgba(234, 88, 12, 0.52)');
      g.addColorStop(0.55, 'rgba(153, 27, 27, 0.28)');
      g.addColorStop(1, 'rgba(24, 9, 7, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Branching molten magma fissures & flowing incandescent veins
    for (let i = 0; i < 52; i++) {
      let cx = Math.random() * 512;
      let cy = Math.random() * 512;
      const pts: [number, number][] = [[cx, cy]];
      const steps = 6 + Math.floor(Math.random() * 6);
      for (let s = 0; s < steps; s++) {
        cx += (Math.random() - 0.35) * 48;
        cy += (Math.random() - 0.5) * 34;
        pts.push([cx, cy]);
      }

      // Outer orange bloom stroke
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.55)';
      ctx.lineWidth = 6 + Math.random() * 7;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.stroke();

      // Inner incandescent yellow-white magma vein
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
      ctx.lineWidth = 1.6 + Math.random() * 2.2;
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 3);
    tex.anisotropy = anisotropy;
    texCache.magmaColor = tex;
  }
  return texCache.magmaColor;
}

const biomeRiverCache = new Map<string, THREE.CanvasTexture>();

export function getBiomeRiverTexture(
  mode: 'magma' | 'glacier' | 'storm' | 'emerald' | 'astral',
  anisotropy = 4
): THREE.CanvasTexture {
  if (mode === 'magma') return getMagmaTexture(anisotropy);
  const cached = biomeRiverCache.get(mode);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(512);
  const cfg =
    mode === 'glacier'
      ? {
          bg: '#082f49',
          glow1: 'rgba(56, 189, 248, 0.45)',
          glow2: 'rgba(14, 165, 233, 0.25)',
          vein1: 'rgba(125, 211, 252, 0.65)',
          vein2: 'rgba(240, 249, 255, 0.9)',
        }
      : mode === 'storm'
        ? {
            bg: '#0f172a',
            glow1: 'rgba(59, 130, 246, 0.48)',
            glow2: 'rgba(99, 102, 241, 0.3)',
            vein1: 'rgba(96, 165, 250, 0.65)',
            vein2: 'rgba(224, 242, 254, 0.92)',
          }
        : mode === 'emerald'
          ? {
              bg: '#042f2e',
              glow1: 'rgba(16, 185, 129, 0.48)',
              glow2: 'rgba(5, 150, 105, 0.28)',
              vein1: 'rgba(52, 211, 153, 0.65)',
              vein2: 'rgba(209, 250, 229, 0.88)',
            }
          : {
              bg: '#1e0938',
              glow1: 'rgba(192, 38, 211, 0.5)',
              glow2: 'rgba(124, 58, 237, 0.3)',
              vein1: 'rgba(232, 121, 249, 0.65)',
              vein2: 'rgba(125, 211, 252, 0.9)',
            };

  ctx.fillStyle = cfg.bg;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 65; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 24 + Math.random() * 54;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, cfg.glow1);
    g.addColorStop(0.55, cfg.glow2);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 50; i++) {
    let cx = Math.random() * 512;
    let cy = Math.random() * 512;
    const pts: [number, number][] = [[cx, cy]];
    const steps = 6 + Math.floor(Math.random() * 6);
    for (let s = 0; s < steps; s++) {
      cx += (Math.random() - 0.35) * 48;
      cy += (Math.random() - 0.5) * 34;
      pts.push([cx, cy]);
    }
    ctx.strokeStyle = cfg.vein1;
    ctx.lineWidth = 5 + Math.random() * 6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.stroke();

    ctx.strokeStyle = cfg.vein2;
    ctx.lineWidth = 1.6 + Math.random() * 2;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 3);
  tex.anisotropy = anisotropy;
  biomeRiverCache.set(mode, tex);
  return tex;
}

export function getBrushedMetalTexture(anisotropy = 4): THREE.CanvasTexture {
  if (!texCache.metalColor) {
    const [c, ctx] = makeCanvas(128);
    ctx.fillStyle = '#b8c4d4';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y++) {
      const v = 165 + Math.floor(Math.random() * 55);
      ctx.fillStyle = `rgb(${v},${v + 4},${v + 10})`;
      ctx.fillRect(0, y, 128, 1);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = anisotropy;
    texCache.metalColor = tex;
  }
  return texCache.metalColor;
}

export function getContactShadowTexture(): THREE.CanvasTexture {
  if (!texCache.contactShadow) {
    const [c, ctx] = makeCanvas(128);
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
    g.addColorStop(0.55, 'rgba(0, 0, 0, 0.42)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    texCache.contactShadow = tex;
  }
  return texCache.contactShadow;
}

export function getRuneRingTexture(anisotropy = 4): THREE.CanvasTexture {
  if (!texCache.runeCircle) {
    const [c, ctx] = makeCanvas(512);
    ctx.clearRect(0, 0, 512, 512);

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(256, 256, 232, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(256, 256, 200, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(256, 256, 152, 0, Math.PI * 2);
    ctx.stroke();

    // Arcane geometric ticks & rune triangles
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const r1 = i % 2 === 0 ? 196 : 208;
      const r2 = 230;
      ctx.beginPath();
      ctx.moveTo(256 + Math.cos(a) * r1, 256 + Math.sin(a) * r1);
      ctx.lineTo(256 + Math.cos(a) * r2, 256 + Math.sin(a) * r2);
      ctx.stroke();

      if (i % 3 === 0) {
        ctx.save();
        ctx.translate(256 + Math.cos(a) * 176, 256 + Math.sin(a) * 176);
        ctx.rotate(a + Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(8, 8);
        ctx.lineTo(-8, 8);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }
    }

    // Inner hexagram
    for (let p = 0; p < 2; p++) {
      ctx.beginPath();
      for (let i = 0; i <= 3; i++) {
        const a = (i / 3) * Math.PI * 2 + (p * Math.PI) / 3;
        const x = 256 + Math.cos(a) * 148;
        const y = 256 + Math.sin(a) * 148;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = anisotropy;
    texCache.runeCircle = tex;
  }
  return texCache.runeCircle;
}

export function getDragonScaleTextures(anisotropy = 8): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  if (!texCache.dragonScaleColor || !texCache.dragonScaleBump) {
    const size = 512;
    const [cCol, ctxC] = makeCanvas(size);
    const [cBmp, ctxB] = makeCanvas(size);

    ctxC.fillStyle = '#380909';
    ctxC.fillRect(0, 0, size, size);
    ctxB.fillStyle = '#242424';
    ctxB.fillRect(0, 0, size, size);

    const rows = 14;
    const cols = 10;
    const rowH = size / rows;
    const colW = size / cols;

    for (let r = -1; r <= rows; r++) {
      const offsetX = (r % 2) * (colW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const cx = c * colW + offsetX;
        const cy = r * rowH;
        const shade = 0.78 + Math.random() * 0.34;
        const cr = Math.min(255, Math.floor(138 * shade));
        const cg = Math.min(255, Math.floor(24 * shade));
        const cb = Math.min(255, Math.floor(22 * shade));

        // Overlapping pointed dragon scale shield
        const drawScalePath = (ctx: CanvasRenderingContext2D, radX: number, radY: number) => {
          ctx.beginPath();
          ctx.moveTo(cx, cy - radY * 0.65);
          ctx.quadraticCurveTo(cx + radX, cy - radY * 0.1, cx + radX * 0.72, cy + radY * 0.55);
          ctx.lineTo(cx, cy + radY * 1.05);
          ctx.lineTo(cx - radX * 0.72, cy + radY * 0.55);
          ctx.quadraticCurveTo(cx - radX, cy - radY * 0.1, cx, cy - radY * 0.65);
          ctx.closePath();
        };

        const gC = ctxC.createRadialGradient(cx, cy - rowH * 0.1, 1, cx, cy + rowH * 0.2, colW * 0.75);
        gC.addColorStop(0, `rgb(${Math.min(255, cr + 48)}, ${Math.min(255, cg + 26)}, ${cb})`);
        gC.addColorStop(0.65, `rgb(${cr}, ${cg}, ${cb})`);
        gC.addColorStop(1, '#1a0404');

        drawScalePath(ctxC, colW * 0.58, rowH * 0.85);
        ctxC.fillStyle = gC;
        ctxC.fill();
        ctxC.strokeStyle = 'rgba(18, 4, 4, 0.82)';
        ctxC.lineWidth = 1.4;
        ctxC.stroke();

        // Central longitudinal keel ridge per scale
        ctxC.strokeStyle = 'rgba(245, 158, 11, 0.22)';
        ctxC.lineWidth = 1.1;
        ctxC.beginPath();
        ctxC.moveTo(cx, cy - rowH * 0.35);
        ctxC.lineTo(cx, cy + rowH * 0.85);
        ctxC.stroke();

        // Matching bump scale relief
        const gB = ctxB.createRadialGradient(cx, cy, 1, cx, cy + rowH * 0.15, colW * 0.72);
        gB.addColorStop(0, '#f0f0f0');
        gB.addColorStop(0.65, '#9c9c9c');
        gB.addColorStop(1, '#181818');
        drawScalePath(ctxB, colW * 0.56, rowH * 0.82);
        ctxB.fillStyle = gB;
        ctxB.fill();
        ctxB.strokeStyle = '#101010';
        ctxB.lineWidth = 1.5;
        ctxB.stroke();
      }
    }

    const map = new THREE.CanvasTexture(cCol);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(3, 2);
    map.anisotropy = anisotropy;

    const bump = new THREE.CanvasTexture(cBmp);
    bump.colorSpace = THREE.NoColorSpace;
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
    bump.repeat.set(3, 2);
    bump.anisotropy = anisotropy;

    texCache.dragonScaleColor = map;
    texCache.dragonScaleBump = bump;
  }
  return { map: texCache.dragonScaleColor, bumpMap: texCache.dragonScaleBump };
}

export function getDragonMistTexture(): THREE.CanvasTexture {
  if (!texCache.dragonMist) {
    const size = 256;
    const [c, ctx] = makeCanvas(size);
    ctx.clearRect(0, 0, size, size);

    // Multi-lobe soft wispy mist cloud puff fading cleanly to zero at edges
    const lobes = [
      { x: 128, y: 128, r: 108, a: 0.48 },
      { x: 96, y: 112, r: 76, a: 0.34 },
      { x: 158, y: 118, r: 74, a: 0.32 },
      { x: 114, y: 154, r: 72, a: 0.3 },
      { x: 148, y: 148, r: 68, a: 0.28 },
      { x: 128, y: 92, r: 64, a: 0.24 },
    ];
    for (const l of lobes) {
      const g = ctx.createRadialGradient(l.x, l.y, 2, l.x, l.y, l.r);
      g.addColorStop(0, `rgba(255, 255, 255, ${l.a})`);
      g.addColorStop(0.45, `rgba(255, 255, 255, ${l.a * 0.55})`);
      g.addColorStop(0.8, `rgba(255, 255, 255, ${l.a * 0.14})`);
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    texCache.dragonMist = tex;
  }
  return texCache.dragonMist;
}

export function getParticleGlowTexture(): THREE.CanvasTexture {
  if (!texCache.particleGlow) {
    const [c, ctx] = makeCanvas(64);
    const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.65)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    texCache.particleGlow = tex;
  }
  return texCache.particleGlow;
}

export function createVolcanicSkyDome(
  radius = 130,
  palette?: { zenith: string; mid: string; ember: string; horizon: string }
): THREE.Mesh {
  const geo = new THREE.SphereGeometry(radius, 36, 22);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();

  const zenith = new THREE.Color(palette?.zenith ?? '#070a14');
  const midSky = new THREE.Color(palette?.mid ?? '#181326');
  const emberDusk = new THREE.Color(palette?.ember ?? '#5a1f10');
  const calderaHorizon = new THREE.Color(palette?.horizon ?? '#9a3412');

  for (let i = 0; i < pos.count; i++) {
    const ny = pos.getY(i) / radius; // -1 .. +1
    if (ny >= 0.35) {
      c.copy(zenith).lerp(midSky, 1 - (ny - 0.35) / 0.65);
    } else if (ny >= 0.02) {
      c.copy(midSky).lerp(emberDusk, 1 - (ny - 0.02) / 0.33);
    } else if (ny >= -0.18) {
      c.copy(emberDusk).lerp(calderaHorizon, (0.02 - ny) / 0.2);
    } else {
      c.copy(calderaHorizon).lerp(zenith, Math.min(1, (-0.18 - ny) / 0.5));
    }
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
  });
  return new THREE.Mesh(geo, mat);
}

export function createJaggedMountainRidge(opts: {
  width: number;
  depth: number;
  maxHeight: number;
  segX?: number;
  segZ?: number;
  seed?: number;
  peakColor?: string;
  slopeColor?: string;
  emberColor?: string;
}): THREE.Mesh {
  const segX = opts.segX ?? 68;
  const segZ = opts.segZ ?? 14;
  const seed = opts.seed ?? 1.7;
  const geo = new THREE.PlaneGeometry(opts.width, opts.depth, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const peakColor = new THREE.Color(opts.peakColor ?? '#161b28');
  const slopeColor = new THREE.Color(opts.slopeColor ?? '#231820');
  const emberBaseColor = new THREE.Color(opts.emberColor ?? '#5c2010');
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const nx = x / (opts.width * 0.5);
    const nz = z / (opts.depth * 0.5);

    // Taper to 0 at front/back Z edges so ridge blends naturally into caldera mist
    const zMask = Math.max(0, 1 - nz * nz);
    const ridge1 = 1 - Math.abs(Math.sin(x * 0.085 + seed));
    const ridge2 = 1 - Math.abs(Math.sin(x * 0.21 - seed * 1.9 + z * 0.18));
    const crag = Math.sin(x * 0.45 + z * 0.35 + seed) * 0.5 + 0.5;
    const hNorm = Math.pow(ridge1 * 0.62 + ridge2 * 0.28 + crag * 0.1, 1.45) * zMask;
    const edgeFade = Math.max(0.15, 1 - Math.pow(Math.abs(nx), 3) * 0.85);
    const y = hNorm * edgeFade * opts.maxHeight;
    pos.setY(i, y);

    if (y < opts.maxHeight * 0.22) {
      tmpColor.copy(emberBaseColor).lerp(slopeColor, y / Math.max(0.01, opts.maxHeight * 0.22));
    } else {
      tmpColor.copy(slopeColor).lerp(peakColor, Math.min(1, (y - opts.maxHeight * 0.22) / (opts.maxHeight * 0.6)));
    }
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.06,
    flatShading: true,
  });
  return new THREE.Mesh(geo, mat);
}

export function disposeObjectHierarchy(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}
