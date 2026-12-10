import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { gameAudio } from '../game/audio';
import { CHARACTERS, LOADING_TIPS } from '../game/catalog';
import { ARENA_MAPS } from '../game/maps';
import { FourDTesseractField } from '../game/fourDEffects';
import { animateFighter3DRig, buildFighter3DRig } from '../game/threeModels';
import {
  afterSoftwareDraw,
  computeUltraHdDpr,
  createJaggedMountainRidge,
  createStudioRenderer,
  createVolcanicSkyDome,
  disposeObjectHierarchy,
  getBasaltTextures,
  getGlacialIceTextures,
  getSandstoneTextures,
} from '../game/threeShared';
import { getStageDimensions } from '../game/viewport';
import { CharacterId, MapId } from '../game/types';

interface LoadingScreenProps {
  p1CharId: CharacterId;
  p2CharId: CharacterId;
  mapId?: MapId;
  onReady: () => void;
}

export function LoadingScreen({ p1CharId, p2CharId, mapId, onReady }: LoadingScreenProps) {
  const [progress, setProgress] = useState(0);
  const [tipIndex] = useState(() => Math.floor(Math.random() * LOADING_TIPS.length));
  const stageMountRef = useRef<HTMLDivElement | null>(null);

  const p1 = CHARACTERS[p1CharId];
  const p2 = CHARACTERS[p2CharId];
  const mapDef = ARENA_MAPS[mapId ?? 'volcanic_maw'];

  useEffect(() => {
    const start = performance.now();
    const duration = 1400;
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

  // 3D/4D Dual Face-off Arena Preview Stage
  useEffect(() => {
    const mount = stageMountRef.current;
    if (!mount) return;

    let bundle: ReturnType<typeof createStudioRenderer>;
    try {
      bundle = createStudioRenderer(mount, { exposure: 1.06, shadows: false });
    } catch {
      return;
    }

    const { renderer, isSoftwareGl, envTexture } = bundle;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(mapDef.skyZenith);
    scene.fog = new THREE.FogExp2(mapDef.fogColor, 0.032);
    scene.environment = envTexture;

    const camera = new THREE.PerspectiveCamera(
      40,
      Math.max(1, mount.clientWidth) / Math.max(1, mount.clientHeight),
      0.1,
      60
    );
    camera.position.set(0, 1.85, 6.2);
    camera.lookAt(0, 1.32, 0);

    const hemi = new THREE.HemisphereLight(mapDef.hemiSky, mapDef.hemiGround, 0.85);
    const p1Light = new THREE.PointLight(p1.accentHex, 1.6, 12);
    p1Light.position.set(-2.5, 2.6, 2.2);
    const p2Light = new THREE.PointLight(p2.accentHex, 1.6, 12);
    p2Light.position.set(2.5, 2.6, 2.2);
    const dirLight = new THREE.DirectionalLight(mapDef.sunColor, 1.85);
    dirLight.position.set(0, 6, 4);
    scene.add(hemi, p1Light, p2Light, dirLight);

    const texPair =
      mapDef.id === 'desert_oasis'
        ? getSandstoneTextures(isSoftwareGl ? 1 : 4)
        : mapDef.id === 'glacial_spire'
          ? getGlacialIceTextures(isSoftwareGl ? 1 : 4)
          : getBasaltTextures(isSoftwareGl ? 1 : 4);
    const cliffMat = new THREE.MeshStandardMaterial({
      map: texPair.map,
      bumpMap: texPair.bumpMap,
      bumpScale: 0.06,
      color: mapDef.cliffTint,
      roughness: mapDef.id === 'glacial_spire' ? 0.36 : 0.82,
      metalness: mapDef.id === 'glacial_spire' ? 0.22 : 0.14,
    });
    const daisL = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.7, 0.5, 20), cliffMat);
    daisL.position.set(-2.1, -0.25, 0);
    const daisR = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.7, 0.5, 20), cliffMat);
    daisR.position.set(2.1, -0.25, 0);
    scene.add(daisL, daisR);

    const p1Rig = buildFighter3DRig(p1CharId, p1.signatureWeaponId);
    p1Rig.root.position.set(-2.05, 0, 0);
    p1Rig.root.rotation.y = 0.25;

    const p2Rig = buildFighter3DRig(p2CharId, p2.signatureWeaponId);
    p2Rig.root.position.set(2.05, 0, 0);
    p2Rig.root.rotation.y = -0.25;

    scene.add(p1Rig.root, p2Rig.root);

    scene.add(
      createVolcanicSkyDome(45, {
        zenith: mapDef.skyZenith,
        mid: mapDef.skyMid,
        ember: mapDef.skyEmber,
        horizon: mapDef.skyHorizon,
      })
    );
    const ridge = createJaggedMountainRidge({
      width: 34,
      depth: 10,
      maxHeight: 6.5,
      segX: 40,
      segZ: 8,
      seed: 3.1,
      peakColor: mapDef.mountainPeak,
      slopeColor: mapDef.mountainSlope,
      emberColor: mapDef.mountainEmber,
    });
    ridge.position.set(0, -1.6, -11);
    scene.add(ridge);

    // Subtle 4D Chrono-Gate Tesseract framing the VS clash
    const tesseract = new FourDTesseractField({
      radius: 1.5,
      primaryHex: mapDef.coreColor,
      secondaryHex: mapDef.beaconCore,
      showRings: true,
    });
    tesseract.group.position.set(0, 1.38, -0.9);
    tesseract.setOpacity(0.28);
    scene.add(tesseract.group);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const onResize = () => {
      const { width: w, height: h } = getStageDimensions(mount);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(computeUltraHdDpr(w, h, isSoftwareGl));
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(mount);

    let disposed = false;
    let rafId = 0;
    let timerId = 0;
    let last = performance.now();
    let elapsed = 0;

    const renderLoop = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      elapsed += dt;

      camera.position.z = 6.2 - Math.min(0.5, elapsed * 0.28);
      camera.lookAt(0, 1.28, 0);

      tesseract.update(elapsed, 1.65);
      animateFighter3DRig(p1Rig, {
        time: elapsed,
        facing: 1,
        aimAngleRad: 0.3,
        aimPull: 0.35,
        throwSwing: 0,
        hitFlash: 0,
        flourishTimer: 0,
      });
      animateFighter3DRig(p2Rig, {
        time: elapsed,
        facing: -1,
        aimAngleRad: 0.3,
        aimPull: 0.35,
        throwSwing: 0,
        hitFlash: 0,
        flourishTimer: 0,
      });

      renderer.render(scene, camera);
      if (isSoftwareGl) {
        timerId = afterSoftwareDraw(renderer, renderLoop);
      } else {
        rafId = requestAnimationFrame(renderLoop);
      }
    };

    if (isSoftwareGl) {
      timerId = window.setTimeout(renderLoop, 16);
    } else {
      rafId = requestAnimationFrame(renderLoop);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      ro.disconnect();
      tesseract.dispose();
      disposeObjectHierarchy(scene);
      bundle.dispose();
    };
  }, [mapDef, p1.accentHex, p1.signatureWeaponId, p1CharId, p2.accentHex, p2.signatureWeaponId, p2CharId]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between bg-[#090b10] text-slate-100">
      <div className="relative flex-1 overflow-hidden">
        {/* Live 3D + 4D VS Face-off Stage */}
        <div ref={stageMountRef} className="absolute inset-0 h-full w-full" />

        {/* Subtle Dark Gradient Scrim for Text Contrast */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090b10] via-transparent to-black/50" />

        {/* P1 Nameplate */}
        <div className="pointer-events-none absolute bottom-3 left-5 md:bottom-8 md:left-14">
          <p className="text-[11px] font-medium tracking-wider text-amber-400 sm:text-xs">
            {p1.title} · Player 1
          </p>
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-white md:text-5xl">
            {p1.codeName}
          </h2>
        </div>

        {/* P2 Nameplate */}
        <div className="pointer-events-none absolute bottom-3 right-5 text-right md:bottom-8 md:right-14">
          <p className="text-[11px] font-medium tracking-wider text-rose-400 sm:text-xs">
            {p2.title} · Challenger
          </p>
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-white md:text-5xl">
            {p2.codeName}
          </h2>
        </div>

        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full border border-amber-400/60 bg-[#0b0d13]/90 shadow-[0_0_40px_rgba(249,115,22,0.5)] md:h-20 md:w-20">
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
            3D Arena · {mapDef.name} · {mapDef.subtitle}
          </p>
        </div>
      </div>
    </div>
  );
}
