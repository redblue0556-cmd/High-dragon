import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Box,
  ChevronDown,
  Flame,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Skull,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { gameAudio } from '../game/audio';
import { BattleConfig, BattleEngine, CameraViewMode } from '../game/battleEngine';
import { CHARACTERS, WEAPONS } from '../game/catalog';
import { ARENA_MAPS } from '../game/maps';
import { multiplayerClient } from '../game/multiplayer';
import { BattleHudSnapshot, BattleSummary, RoomSnapshot, WeaponId } from '../game/types';
import { CharacterPortrait } from './CharacterPortrait';

interface BattleViewProps {
  config: BattleConfig;
  unlockedWeapons: WeaponId[];
  mabarRoom?: RoomSnapshot | null;
  isMuted: boolean;
  onToggleMute: () => void;
  onCompleteSummary: (summary: BattleSummary) => void;
  onRestart: () => void;
  onExitToLobby: () => void;
}

const CAMERA_MODES: { id: CameraViewMode; label: string }[] = [
  { id: '2.5D', label: '2.5D' },
  { id: '3D', label: '3D' },
  { id: '4D', label: '4D' },
];

export function BattleView({
  config,
  unlockedWeapons,
  mabarRoom,
  isMuted,
  onToggleMute,
  onCompleteSummary,
  onRestart,
  onExitToLobby,
}: BattleViewProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BattleEngine | null>(null);
  const [weaponMenuOpen, setWeaponMenuOpen] = useState(false);
  const [cameraMode, setCameraMode] = useState<CameraViewMode>('2.5D');
  const [summary, setSummary] = useState<BattleSummary | null>(null);
  const [peerDisconnected, setPeerDisconnected] = useState(false);

  const localSlot = config.localSlot ?? 'P1';

  const [hud, setHud] = useState<BattleHudSnapshot>({
    turn: 'P1',
    phase: config.mode === 'ONLINE_MABAR' && localSlot === 'P2' ? 'REMOTE_WAIT' : 'AIM',
    round: 1,
    wind: config.initialWind ?? 0,
    mapId: config.mapId ?? 'volcanic_maw',
    p1Hp: CHARACTERS[config.p1CharId].maxHp,
    p1MaxHp: CHARACTERS[config.p1CharId].maxHp,
    p1WeaponId: config.p1WeaponId,
    p1Combo: 0,
    p1StepsLeft: 2,
    p1LastShot: null,
    p1DotTurns: null,
    p2Hp: CHARACTERS[config.p2CharId].maxHp,
    p2MaxHp: CHARACTERS[config.p2CharId].maxHp,
    p2WeaponId: config.p2WeaponId,
    p2Combo: 0,
    p2StepsLeft: 2,
    p2LastShot: null,
    p2DotTurns: null,
    aimPreview: { angleDeg: 34, powerPct: 68, active: true },
    isPaused: false,
    bannerText: 'ROUND 1',
  });

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const engine = new BattleEngine(
      viewport,
      config,
      (snapshot) => setHud(snapshot),
      (matchSummary) => {
        setSummary(matchSummary);
        onCompleteSummary(matchSummary);
      }
    );
    engineRef.current = engine;
    engine.start();

    let unsubscribeMp: (() => void) | null = null;
    if (config.mode === 'ONLINE_MABAR') {
      unsubscribeMp = multiplayerClient.subscribe((ev) => {
        if (ev.type === 'shot:fired') {
          if (ev.owner === localSlot) {
            engine.setPendingServerWind(ev.nextWind);
          } else {
            engine.applyRemoteShot(
              ev.owner,
              ev.angleDeg,
              ev.powerPct,
              ev.weaponId,
              ev.nextWind
            );
          }
        } else if (ev.type === 'weapon:switched') {
          if (ev.slot !== localSlot) {
            engine.applyRemoteWeaponSwitch(ev.slot, ev.weaponId);
          }
        } else if (ev.type === 'step:moved') {
          if (ev.slot !== localSlot) {
            engine.applyRemoteStepMove(ev.slot, ev.dir);
          }
        } else if (ev.type === 'aim:synced') {
          if (ev.slot !== localSlot) {
            engine.applyRemoteAim(ev.slot, ev.angleDeg, ev.powerPct, ev.pulling);
          }
        } else if (ev.type === 'room:state') {
          const peer = localSlot === 'P1' ? ev.room.p2 : ev.room.p1;
          setPeerDisconnected(!peer || !peer.connected);
        } else if (ev.type === 'disconnected') {
          setPeerDisconnected(true);
        }
      });
    }

    const handleKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        setWeaponMenuOpen(false);
        setHud((prev) => {
          const next = !prev.isPaused;
          engine.setPaused(next);
          return { ...prev, isPaused: next };
        });
      }
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      unsubscribeMp?.();
      window.removeEventListener('keydown', handleKey);
      engine.dispose();
      engineRef.current = null;
    };
  }, [config, localSlot, onCompleteSummary]);

  const p1Def = CHARACTERS[config.p1CharId];
  const p2Def = CHARACTERS[config.p2CharId];
  const p1Pct = Math.max(0, Math.round((hud.p1Hp / hud.p1MaxHp) * 100));
  const p2Pct = Math.max(0, Math.round((hud.p2Hp / hud.p2MaxHp) * 100));

  const p1DisplayName =
    config.mode === 'ONLINE_MABAR' && mabarRoom?.p1 ? mabarRoom.p1.name : p1Def.codeName;
  const p2DisplayName =
    config.mode === 'ONLINE_MABAR' && mabarRoom?.p2 ? mabarRoom.p2.name : p2Def.codeName;

  const activeMapDef = ARENA_MAPS[hud.mapId];
  const activeStepsLeft = hud.turn === 'P1' ? hud.p1StepsLeft : hud.p2StepsLeft;
  const activeTurnWeaponId = hud.turn === 'P1' ? hud.p1WeaponId : hud.p2WeaponId;
  const isLocalTurn =
    config.mode === 'ONLINE_MABAR'
      ? hud.turn === localSlot
      : !(config.mode === 'VS_AI' && hud.turn === 'P2');
  const canSwitchWeapon = hud.phase === 'AIM' && isLocalTurn && !hud.isPaused;

  const togglePause = () => {
    if (!engineRef.current || summary) return;
    gameAudio.playUiClick();
    const next = !hud.isPaused;
    engineRef.current.setPaused(next);
    setWeaponMenuOpen(false);
  };

  const handleCameraSwitch = (mode: CameraViewMode) => {
    gameAudio.playUiClick();
    setCameraMode(mode);
    engineRef.current?.setCameraMode(mode);
  };

  const turnLabel =
    config.mode === 'ONLINE_MABAR'
      ? hud.turn === localSlot
        ? 'Your Turn'
        : `${hud.turn === 'P1' ? p1DisplayName : p2DisplayName}'s Turn`
      : hud.turn === 'P1'
        ? p1Def.codeName
        : config.mode === 'VS_AI'
          ? `${p2Def.codeName} (AI)`
          : p2Def.codeName;

  const summaryHeadline = !summary
    ? ''
    : config.mode === 'ONLINE_MABAR'
      ? summary.winner === localSlot
        ? 'VICTORY'
        : 'DEFEAT'
      : summary.winner === 'P1'
        ? 'VICTORY'
        : config.mode === 'LOCAL_2P'
          ? 'PLAYER 2 WINS'
          : 'DEFEAT';

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#090b12]">
      {/* Isolated 3D/4D WebGL Viewport Container */}
      <div ref={viewportRef} className="relative block h-full w-full touch-none" />

      {/* Unobtrusive Top & Bottom Perimeter HUD (pointer-events-none wrapper, opaque panels without blur over WebGL) */}
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between px-[max(0.75rem,env(safe-area-inset-left))] py-2.5 pr-[max(0.75rem,env(safe-area-inset-right))] sm:p-4">
        {/* Top Row: P1 Status | Wind & 2.5D/3D/4D Camera | P2 Status + Controls */}
        <div className="flex items-start justify-between gap-2 sm:gap-3">
          {/* Player 1 Cluster */}
          <div className="pointer-events-auto flex w-40 flex-col gap-1 sm:w-64">
            <div className="flex items-center gap-2">
              <CharacterPortrait
                charId={config.p1CharId}
                className={`h-8 w-8 shrink-0 rounded-md border-2 sm:h-11 sm:w-11 sm:rounded-lg ${
                  hud.turn === 'P1' ? 'border-amber-400' : 'border-slate-700'
                }`}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-1.5">
                  <span className="truncate font-display text-xs font-bold text-white sm:text-sm">
                    {p1DisplayName}
                  </span>
                  <span className="font-mono-num shrink-0 text-[11px] font-bold text-slate-200 sm:text-xs">
                    {hud.p1Hp}/{hud.p1MaxHp}
                  </span>
                </div>
                <div className="mt-0.5 h-2 w-full overflow-hidden rounded-sm border border-slate-700 bg-slate-950 sm:mt-1 sm:h-2.5">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-[width] duration-150"
                    style={{ width: `${p1Pct}%` }}
                  />
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-300 sm:text-[11px]">
                  <span>
                    P1{config.mode === 'ONLINE_MABAR' && localSlot === 'P1' ? ' (You)' : ''}
                  </span>
                  {hud.p1Combo >= 2 && (
                    <span className="font-mono-num font-bold text-amber-400">
                      x{hud.p1Combo}
                    </span>
                  )}
                  {hud.p1DotTurns && (
                    <span className="flex items-center gap-0.5 text-amber-300">
                      {hud.p1DotTurns.type === 'poison' ? (
                        <Skull className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Flame className="h-3 w-3 text-orange-400" />
                      )}
                      {hud.p1DotTurns.type === 'poison' ? 'Poison' : 'Burn'}
                    </span>
                  )}
                  {hud.p1LastShot && (
                    <span className="font-mono-num truncate text-slate-400">
                      Last {hud.p1LastShot.angleDeg}°·{hud.p1LastShot.powerPct}%
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Center Wind & Round Compass + 2.5D/3D/4D Camera Switch */}
          <div className="pointer-events-auto flex flex-col items-center gap-1.5">
            <div className="flex flex-col items-center rounded-lg border border-slate-700/80 bg-[#0d1018]/95 px-2.5 py-1 text-center shadow-lg sm:px-4 sm:py-1.5">
              <span className="whitespace-nowrap text-[10px] font-medium tracking-wider text-slate-400 sm:text-[11px]">
                R<span className="font-mono-num text-amber-400">{hud.round}</span>
                <span className="mx-1" aria-hidden="true">
                  ·
                </span>
                {turnLabel}
                <span className="mx-1 hidden sm:inline" aria-hidden="true">
                  ·
                </span>
                <span className="hidden text-slate-300 sm:inline">{activeMapDef.name}</span>
              </span>

              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-100 sm:mt-0.5 sm:gap-2 sm:text-sm">
                <Wind className="h-3.5 w-3.5 text-sky-400 sm:h-4 sm:w-4" />
                {hud.wind < 0 ? <ArrowLeft className="h-3.5 w-3.5 text-amber-400 sm:h-4 sm:w-4" /> : null}
                <span className="font-mono-num whitespace-nowrap">
                  {Math.abs(hud.wind).toFixed(1)} m/s
                </span>
                {hud.wind >= 0 ? <ArrowRight className="h-3.5 w-3.5 text-amber-400 sm:h-4 sm:w-4" /> : null}
              </div>
            </div>

            {/* Dimension Perspective Toggle: 2.5D | 3D | 4D */}
            <div className="flex items-center gap-0.5 rounded-lg border border-slate-700/80 bg-[#0d1018]/95 p-0.5 text-[10px] font-bold">
              <Box className="mx-1 h-3 w-3 text-amber-400" />
              {CAMERA_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleCameraSwitch(m.id)}
                  className={`rounded px-2 py-0.5 transition-colors ${
                    cameraMode === m.id
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Player 2 Cluster + Pause/Audio */}
          <div className="pointer-events-auto flex items-start gap-1.5 sm:gap-2.5">
            <div className="flex w-36 flex-col gap-1 sm:w-60">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1 text-right">
                  <div className="flex items-baseline justify-between gap-1.5">
                    <span className="font-mono-num shrink-0 text-[11px] font-bold text-slate-200 sm:text-xs">
                      {hud.p2Hp}/{hud.p2MaxHp}
                    </span>
                    <span className="truncate font-display text-xs font-bold text-white sm:text-sm">
                      {p2DisplayName}
                    </span>
                  </div>
                  <div className="mt-0.5 h-2 w-full overflow-hidden rounded-sm border border-slate-700 bg-slate-950 sm:mt-1 sm:h-2.5">
                    <div
                      className="ml-auto h-full bg-gradient-to-l from-rose-600 to-orange-400 transition-[width] duration-150"
                      style={{ width: `${p2Pct}%` }}
                    />
                  </div>
                  <div className="mt-0.5 flex items-center justify-end gap-1.5 text-[10px] text-slate-300 sm:text-[11px]">
                    {hud.p2Combo >= 2 && (
                      <span className="font-mono-num font-bold text-amber-400">
                        x{hud.p2Combo}
                      </span>
                    )}
                    {hud.p2DotTurns && (
                      <span className="text-amber-300">
                        {hud.p2DotTurns.type === 'poison' ? 'Poison' : 'Burn'}
                      </span>
                    )}
                    <span>
                      {config.mode === 'VS_AI'
                        ? 'AI'
                        : config.mode === 'ONLINE_MABAR' && localSlot === 'P2'
                          ? 'P2 (You)'
                          : 'P2'}
                    </span>
                  </div>
                </div>
                <CharacterPortrait
                  charId={config.p2CharId}
                  className={`h-8 w-8 shrink-0 rounded-md border-2 sm:h-11 sm:w-11 sm:rounded-lg ${
                    hud.turn === 'P2' ? 'border-rose-400' : 'border-slate-700'
                  }`}
                />
              </div>
            </div>

            <div className="flex items-center gap-1 sm:gap-1.5">
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-[#0d1018]/95 text-slate-200 hover:border-amber-400 sm:h-10 sm:w-10"
              >
                {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={togglePause}
                aria-label="Pause duel"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-[#0d1018]/95 text-slate-200 hover:border-amber-400 sm:h-10 sm:w-10"
              >
                <Pause className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Center Banner (Round / Finisher / Mabar Disconnect Alert) */}
        <div className="flex flex-col items-center gap-2">
          {peerDisconnected && config.mode === 'ONLINE_MABAR' && !summary && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-500/50 bg-rose-950/90 px-4 py-1.5 text-xs font-semibold text-rose-200 shadow-lg">
              <Radio className="h-3.5 w-3.5 animate-pulse" />
              <span>Opponent disconnected — waiting for reconnect...</span>
            </div>
          )}

          {hud.bannerText && (
            <div className="rounded-lg border border-amber-500/50 bg-[#0b0d14]/95 px-5 py-1.5 shadow-[0_0_30px_rgba(249,115,22,0.4)] sm:px-6 sm:py-2">
              <span className="font-display text-lg font-extrabold tracking-widest text-amber-400 sm:text-2xl">
                {hud.bannerText}
              </span>
            </div>
          )}
        </div>

        {/* Bottom Perimeter: Weapon Switcher + Aim Telemetry + Control Hint */}
        <div className="flex items-end justify-between gap-2 sm:gap-3">
          <div className="pointer-events-auto relative">
            {weaponMenuOpen && canSwitchWeapon && (
              <div className="dragon-scroll mb-2 grid max-h-[210px] w-64 gap-1.5 overflow-y-auto rounded-lg border border-slate-700 bg-[#10131c] p-2 shadow-2xl sm:max-h-[260px] sm:w-72">
                {unlockedWeapons.map((wId) => {
                  const w = WEAPONS[wId];
                  const active = wId === activeTurnWeaponId;
                  return (
                    <button
                      key={wId}
                      type="button"
                      onClick={() => {
                        engineRef.current?.switchPlayerWeapon(wId);
                        setWeaponMenuOpen(false);
                      }}
                      className={`flex min-h-[40px] items-center justify-between rounded-md px-3 py-1.5 text-left text-xs transition-colors ${
                        active
                          ? 'bg-amber-500 font-bold text-slate-950'
                          : 'bg-slate-900 text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      <span>{w.name}</span>
                      <span className="font-mono-num opacity-80">DMG {w.damage}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              disabled={!canSwitchWeapon}
              onClick={() => {
                gameAudio.playUiClick();
                setWeaponMenuOpen((v) => !v);
              }}
              className={`flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors sm:min-h-[42px] sm:px-3.5 sm:py-2 ${
                canSwitchWeapon
                  ? 'border-slate-700 bg-[#0d1018]/95 text-slate-100 hover:border-amber-400'
                  : 'cursor-not-allowed border-slate-800 bg-[#0d1018]/70 text-slate-500'
              }`}
            >
              <span>{WEAPONS[activeTurnWeaponId].name}</span>
              <ChevronDown className="h-4 w-4" />
            </button>
          </div>

          {hud.aimPreview.active && (
            <div className="pointer-events-auto flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0d1018]/95 px-2 py-1 text-xs text-slate-200 sm:gap-2.5 sm:px-3 sm:py-1.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => engineRef.current?.nudgeAim(-2, 0)}
                  aria-label="Decrease angle"
                  className="flex h-7 w-7 items-center justify-center rounded border border-slate-700 bg-slate-900 font-bold text-slate-200 hover:border-amber-400"
                >
                  -
                </button>
                <span className="px-1 whitespace-nowrap">
                  <span className="hidden sm:inline">Angle </span>
                  <span className="font-mono-num font-bold text-amber-400">
                    {hud.aimPreview.angleDeg}°
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => engineRef.current?.nudgeAim(2, 0)}
                  aria-label="Increase angle"
                  className="flex h-7 w-7 items-center justify-center rounded border border-slate-700 bg-slate-900 font-bold text-slate-200 hover:border-amber-400"
                >
                  +
                </button>
              </div>

              <span className="text-slate-700" aria-hidden="true">
                |
              </span>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => engineRef.current?.nudgeAim(0, -3)}
                  aria-label="Decrease power"
                  className="flex h-7 w-7 items-center justify-center rounded border border-slate-700 bg-slate-900 font-bold text-slate-200 hover:border-sky-400"
                >
                  -
                </button>
                <span className="px-1 whitespace-nowrap">
                  <span className="hidden sm:inline">Pwr </span>
                  <span className="font-mono-num font-bold text-sky-400">
                    {hud.aimPreview.powerPct}%
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => engineRef.current?.nudgeAim(0, 3)}
                  aria-label="Increase power"
                  className="flex h-7 w-7 items-center justify-center rounded border border-slate-700 bg-slate-900 font-bold text-slate-200 hover:border-sky-400"
                >
                  +
                </button>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={activeStepsLeft <= 0}
                  onClick={() => engineRef.current?.stepMove(-1)}
                  aria-label="Step left"
                  title="Step Left (Q)"
                  className="flex h-7 w-7 items-center justify-center rounded border border-slate-700 bg-slate-900 font-bold text-slate-200 hover:border-emerald-400 disabled:opacity-40"
                >
                  &lt;
                </button>
                <span className="font-mono-num px-0.5 text-[11px] text-emerald-400">
                  {activeStepsLeft}
                </span>
                <button
                  type="button"
                  disabled={activeStepsLeft <= 0}
                  onClick={() => engineRef.current?.stepMove(1)}
                  aria-label="Step right"
                  title="Step Right (E)"
                  className="flex h-7 w-7 items-center justify-center rounded border border-slate-700 bg-slate-900 font-bold text-slate-200 hover:border-emerald-400 disabled:opacity-40"
                >
                  &gt;
                </button>
              </div>

              <button
                type="button"
                onClick={() => engineRef.current?.triggerManualFire()}
                className="ml-1 whitespace-nowrap rounded-md bg-gradient-to-r from-red-600 to-amber-500 px-3 py-1.5 font-display text-xs font-extrabold tracking-wider text-white hover:brightness-110"
              >
                FIRE
              </button>
            </div>
          )}

          {config.mode === 'ONLINE_MABAR' && hud.phase === 'REMOTE_WAIT' ? (
            <p className="text-xs font-semibold text-sky-300">
              Waiting for opponent&apos;s shot...
            </p>
          ) : (
            <>
              <p className="hidden text-xs text-slate-400 xl:block">
                Left Drag Aim &amp; Throw · Right Drag 3D Orbit · W/S Angle · A/D Power · Q/E Move · Space Fire
              </p>
              <p className="text-[11px] text-slate-300 xl:hidden">
                Drag &amp; release to throw
              </p>
            </>
          )}
        </div>
      </div>

      {/* Pause Modal */}
      {hud.isPaused && !summary && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-sm space-y-5 rounded-xl border border-slate-700 bg-[#10131c] p-6 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-white">Duel Paused</h2>
            <p className="text-sm text-slate-400">
              Adjust your tactics or return to Dragon Spire HQ.
            </p>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={togglePause}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400"
              >
                <Play className="h-4 w-4" />
                <span>Resume Duel</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playUiClick();
                  onRestart();
                }}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
              >
                <RotateCcw className="h-4 w-4" />
                <span>{config.mode === 'ONLINE_MABAR' ? 'Rematch Online' : 'Restart Duel'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playUiClick();
                  onExitToLobby();
                }}
                className="min-h-[44px] w-full rounded-lg border border-slate-800 bg-transparent px-4 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-900 hover:text-white"
              >
                Return to HQ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory / Defeat Summary Modal */}
      {summary && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md space-y-5 rounded-xl border border-amber-500/40 bg-[#10131c] p-6 shadow-2xl">
            <div className="text-center">
              <p className="text-xs font-medium tracking-wider text-amber-400">
                {activeMapDef.name} · {summary.roundsPlayed} Rounds
              </p>
              <h2 className="mt-1 font-display text-3xl font-extrabold text-white">
                {summaryHeadline}
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-800 bg-[#0b0d13] p-4 text-sm">
              <div>
                <p className="text-xs text-slate-400">
                  {config.mode === 'ONLINE_MABAR' && localSlot === 'P2'
                    ? 'Your Damage Dealt'
                    : 'Damage Dealt'}
                </p>
                <p className="font-mono-num text-lg font-bold text-white">
                  {config.mode === 'ONLINE_MABAR' && localSlot === 'P2'
                    ? summary.p2DamageDealt
                    : summary.p1DamageDealt}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Headshots</p>
                <p className="font-mono-num text-lg font-bold text-amber-400">
                  {config.mode === 'ONLINE_MABAR' && localSlot === 'P2'
                    ? (summary.p2Headshots ?? 0)
                    : summary.p1Headshots}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Longest Hit</p>
                <p className="font-mono-num text-lg font-bold text-sky-400">
                  {config.mode === 'ONLINE_MABAR' && localSlot === 'P2'
                    ? (summary.p2MaxDistanceMeters ?? 0)
                    : summary.maxDistanceMeters}
                  m
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Loot Earned</p>
                <p className="font-mono-num text-lg font-bold text-emerald-400">
                  +{summary.earnedGold}G · +{summary.earnedGems} Gems
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={() => {
                  gameAudio.playUiClick();
                  onRestart();
                }}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400"
              >
                <RotateCcw className="h-4 w-4" />
                <span>{config.mode === 'ONLINE_MABAR' ? 'Rematch' : 'Play Again'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playUiClick();
                  onExitToLobby();
                }}
                className="min-h-[44px] flex-1 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
              >
                Return to HQ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
