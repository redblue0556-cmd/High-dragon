import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Coins,
  Gem,
  Maximize2,
  Radio,
  ScrollText,
  ShoppingBag,
  Swords,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { BattleView } from './components/BattleView';
import { CharacterPortrait } from './components/CharacterPortrait';
import { LoadingScreen } from './components/LoadingScreen';
import { LobbyDrawers } from './components/LobbyDrawers';
import { LobbyStageCanvas } from './components/LobbyStageCanvas';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import {
  requestLandscapeFullscreen,
  RotatePrompt,
  useAutoLandscape,
} from './components/RotatePrompt';
import { gameAudio } from './game/audio';
import { BattleConfig } from './game/battleEngine';
import { CHARACTER_LIST, CHARACTERS, DAILY_MISSIONS, WEAPONS } from './game/catalog';
import { pickRandomMapId } from './game/maps';
import { multiplayerClient, TransportMode } from './game/multiplayer';
import { applyBattleSummaryToProfile, loadProfile, saveProfile } from './game/storage';
import {
  AiDifficulty,
  BattleMode,
  BattleSummary,
  CharacterId,
  LobbyDrawer,
  PlayerProfile,
  RoomSnapshot,
  ScreenMode,
  WeaponId,
} from './game/types';

export default function App() {
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [screen, setScreen] = useState<ScreenMode>('LOBBY');
  const [drawer, setDrawer] = useState<LobbyDrawer>('NONE');
  const [battleMode, setBattleMode] = useState<BattleMode>('VS_AI');
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty>('Warlord');
  const [opponentCharId, setOpponentCharId] = useState<CharacterId>('ironclad');
  const [battleSeed, setBattleSeed] = useState(1);
  const [isMuted, setIsMuted] = useState(false);

  const [mabarRoom, setMabarRoom] = useState<RoomSnapshot | null>(null);
  const [mabarSlot, setMabarSlot] = useState<'P1' | 'P2' | null>(null);
  const [mabarError, setMabarError] = useState<string | null>(null);
  const [mabarBusy, setMabarBusy] = useState(false);
  const [mabarTransport, setMabarTransport] = useState<TransportMode>('idle');

  const profileRef = useRef(profile);
  profileRef.current = profile;

  useEffect(() => {
    saveProfile(profile);
  }, [profile]);

  // Global Mabar WebSocket event listener + ?room=CODE invite link auto-join
  useEffect(() => {
    const unsubscribe = multiplayerClient.subscribe((ev) => {
      if (ev.type === 'transport:status') {
        setMabarTransport(ev.status);
      } else if (ev.type === 'room:joined') {
        setMabarRoom(ev.room);
        setMabarSlot(ev.slot);
        setMabarError(null);
        setMabarBusy(false);
        setBattleMode('ONLINE_MABAR');
      } else if (ev.type === 'room:state') {
        setMabarRoom(ev.room);
        setMabarError(null);
        setMabarBusy(false);
      } else if (ev.type === 'room:error') {
        setMabarError(ev.message);
        setMabarBusy(false);
      } else if (ev.type === 'match:started') {
        setMabarRoom(ev.room);
        setMabarError(null);
        setMabarBusy(false);
        setBattleMode('ONLINE_MABAR');
        setDrawer('NONE');
        requestLandscapeFullscreen();
        gameAudio.playBladeClink();
        setBattleSeed((s) => s + 1);
        setScreen('LOADING');
      }
    });

    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam && roomParam.trim().length >= 3) {
      const code = roomParam.trim().toUpperCase();
      setBattleMode('ONLINE_MABAR');
      setDrawer('MABAR');
      setMabarBusy(true);
      multiplayerClient.joinRoom(
        code,
        profileRef.current.playerName || 'Challenger',
        profileRef.current.selectedCharacterId,
        profileRef.current.equippedWeaponId
      );
    }

    return () => {
      unsubscribe();
    };
  }, []);

  // Sync local fighter/weapon changes to active Mabar room
  useEffect(() => {
    if (mabarRoom) {
      multiplayerClient.updatePlayer(
        profile.selectedCharacterId,
        profile.equippedWeaponId,
        profile.playerName
      );
    }
  }, [mabarRoom !== null, profile.selectedCharacterId, profile.equippedWeaponId, profile.playerName]);

  const handleToggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    gameAudio.setMuted(next);
    if (!next) gameAudio.playUiClick();
  };

  const selectedChar = CHARACTERS[profile.selectedCharacterId];
  const equippedWeapon = WEAPONS[profile.equippedWeaponId];

  const activeBattleConfig = useMemo<BattleConfig>(() => {
    if (battleMode === 'ONLINE_MABAR' && mabarRoom && mabarRoom.p2) {
      return {
        mode: 'ONLINE_MABAR',
        aiDifficulty,
        p1CharId: mabarRoom.p1.charId,
        p1WeaponId: mabarRoom.p1.weaponId,
        p2CharId: mabarRoom.p2.charId,
        p2WeaponId: mabarRoom.p2.weaponId,
        mapId: mabarRoom.mapId ?? pickRandomMapId(),
        localSlot: mabarSlot ?? 'P1',
        initialWind: mabarRoom.wind,
        onLocalFire: (angleDeg, powerPct, weaponId) => {
          multiplayerClient.fireShot(angleDeg, powerPct, weaponId);
        },
        onLocalSwitchWeapon: (weaponId) => {
          multiplayerClient.switchWeapon(weaponId);
        },
        onLocalStepMove: (dir) => {
          multiplayerClient.stepMove(dir);
        },
        onLocalAimSync: (angleDeg, powerPct, pulling) => {
          multiplayerClient.syncAim(angleDeg, powerPct, pulling);
        },
      };
    }

    return {
      mode: battleMode === 'ONLINE_MABAR' ? 'VS_AI' : battleMode,
      aiDifficulty,
      p1CharId: profile.selectedCharacterId,
      p1WeaponId: profile.equippedWeaponId,
      p2CharId: opponentCharId,
      p2WeaponId: CHARACTERS[opponentCharId].signatureWeaponId,
      mapId: pickRandomMapId(),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [battleSeed]);

  const startMatch = useCallback(() => {
    if (battleMode === 'ONLINE_MABAR') {
      if (mabarRoom && mabarRoom.p2 && mabarSlot === 'P1') {
        gameAudio.playBladeClink();
        multiplayerClient.startMatch();
      } else {
        gameAudio.playUiClick();
        setDrawer('MABAR');
      }
      return;
    }

    if (profile.energy <= 0) {
      setDrawer('SHOP');
      return;
    }
    requestLandscapeFullscreen();
    gameAudio.playBladeClink();
    setDrawer('NONE');
    setProfile((prev) => ({
      ...prev,
      energy: Math.max(0, prev.energy - 1),
      lastEnergyTimestamp: Date.now(),
    }));
    setBattleSeed((s) => s + 1);
    setScreen('LOADING');
  }, [battleMode, mabarRoom, mabarSlot, profile.energy]);

  const handleBattleRestart = useCallback(() => {
    if (battleMode === 'ONLINE_MABAR' && mabarRoom && mabarRoom.p2) {
      gameAudio.playBladeClink();
      multiplayerClient.requestRematch();
      return;
    }
    startMatch();
  }, [battleMode, mabarRoom, startMatch]);

  const handleLoadingReady = useCallback(() => {
    setScreen('BATTLE');
  }, []);

  const handleMatchComplete = useCallback(
    (summary: BattleSummary) => {
      const slot = battleMode === 'ONLINE_MABAR' ? (mabarSlot ?? 'P1') : 'P1';
      setProfile((prev) => applyBattleSummaryToProfile(prev, summary, slot));
    },
    [battleMode, mabarSlot]
  );

  useEffect(() => {
    if (screen !== 'LOBBY' || drawer !== 'NONE') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        startMatch();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, drawer, startMatch]);

  const unclaimedMissionsCount = DAILY_MISSIONS.filter((m) => {
    const st = profile.missions[m.id];
    return st && st.progress >= m.target && !st.claimed;
  }).length;

  const { isAutoLandscape, vpWidth, vpHeight } = useAutoLandscape();

  const mabarReadyToStart =
    battleMode === 'ONLINE_MABAR' && Boolean(mabarRoom && mabarRoom.p2 && mabarSlot === 'P1');

  const mainStyle = isAutoLandscape
    ? ({
        position: 'fixed',
        top: 0,
        left: `${vpWidth}px`,
        width: `${vpHeight}px`,
        height: `${vpWidth}px`,
        transform: 'rotate(90deg)',
        transformOrigin: 'top left',
      } as const)
    : undefined;

  return (
    <main
      data-auto-landscape={isAutoLandscape ? '1' : undefined}
      style={mainStyle}
      className="relative h-full w-full overflow-hidden bg-[#0b0d11] text-slate-100"
    >
      <RotatePrompt />

      {screen === 'LOBBY' && (
        <>
          <LobbyStageCanvas
            characterId={profile.selectedCharacterId}
            weaponId={profile.equippedWeaponId}
          />

          {/* Landscape-First Lobby HUD Overlay */}
          <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between px-[max(0.75rem,env(safe-area-inset-left))] py-2.5 pr-[max(0.75rem,env(safe-area-inset-right))] sm:p-5">
            {/* Top Bar: Player Profile, Currencies, Fullscreen Landscape & Audio */}
            <header className="pointer-events-auto flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 rounded-lg border border-slate-700/80 bg-[#0d1018]/90 px-2.5 py-1.5 sm:px-3.5 sm:py-2">
                <CharacterPortrait
                  charId={profile.selectedCharacterId}
                  className="h-8 w-8 rounded-md border border-amber-500/50 sm:h-10 sm:w-10"
                />
                <div>
                  <p className="font-display text-xs font-bold text-white sm:text-sm">
                    {selectedChar.codeName}
                  </p>
                  <p className="text-[11px] text-slate-400 sm:text-xs">
                    {selectedChar.title}
                    <span className="mx-1" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono-num text-slate-200">{profile.stats.wins} Wins</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2.5">
                <div className="flex items-center gap-2.5 rounded-lg border border-slate-700/80 bg-[#0d1018]/90 px-3 py-1.5 text-xs sm:gap-4 sm:px-4 sm:py-2 sm:text-sm">
                  <span className="flex items-center gap-1 font-mono-num font-bold text-amber-400">
                    <Coins className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    {profile.gold}
                  </span>
                  <span className="flex items-center gap-1 font-mono-num font-bold text-sky-400">
                    <Gem className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    {profile.gems}
                  </span>
                  <span className="flex items-center gap-1 font-mono-num font-bold text-emerald-400">
                    <Zap className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    {profile.energy}/{profile.maxEnergy}
                  </span>
                </div>

                <PWAInstallButton />

                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playUiClick();
                    requestLandscapeFullscreen();
                  }}
                  aria-label="Enter fullscreen landscape"
                  title="Fullscreen Landscape"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700/80 bg-[#0d1018]/90 text-slate-200 hover:border-amber-400 sm:h-10 sm:w-10"
                >
                  <Maximize2 className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700/80 bg-[#0d1018]/90 text-slate-200 hover:border-amber-400 sm:h-10 sm:w-10"
                >
                  {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
              </div>
            </header>

            {/* Middle Landscape Row: Left Title & Match Setup | Clear Center Hero | Right-Thumb BATTLE CTA */}
            <div className="flex flex-1 items-center justify-between gap-4 py-1">
              {/* Left Info & Mode Selectors */}
              <div className="max-w-[300px] space-y-2 sm:max-w-md sm:space-y-3">
                <div className="inline-flex items-center gap-2.5 sm:gap-3">
                  <svg
                    width="34"
                    height="34"
                    viewBox="0 0 40 40"
                    fill="none"
                    aria-hidden="true"
                    className="shrink-0 sm:h-10 sm:w-10"
                  >
                    <path
                      d="M20 3L35 12V28L20 37L5 28V12L20 3Z"
                      stroke="#F59E0B"
                      strokeWidth="2"
                      fill="#181210"
                    />
                    <path
                      d="M20 9L27 21L20 30L13 21L20 9Z"
                      fill="#EA580C"
                      stroke="#FCD34D"
                      strokeWidth="1.2"
                    />
                  </svg>
                  <div>
                    <p className="text-[11px] font-medium tracking-wider text-amber-400 sm:text-xs">
                      highdragon.com · Dragon Spire HQ
                    </p>
                    <h1 className="font-display text-xl font-extrabold tracking-wide text-white sm:text-3xl lg:text-4xl">
                      HIGH DRAGON
                    </h1>
                  </div>
                </div>

                <p className="text-[11px] text-slate-300 sm:text-xs">
                  Equipped: <span className="font-semibold text-white">{equippedWeapon.name}</span>
                  <span className="hidden sm:inline"> · Tap fighter to flourish</span>
                </p>

                <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <div className="flex rounded-lg border border-slate-700/80 bg-[#0d1018]/90 p-0.5 sm:p-1">
                    <button
                      type="button"
                      onClick={() => {
                        gameAudio.playUiClick();
                        setBattleMode('VS_AI');
                      }}
                      className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors sm:px-3 sm:py-1.5 sm:text-xs ${
                        battleMode === 'VS_AI'
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      VS AI
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        gameAudio.playUiClick();
                        setBattleMode('LOCAL_2P');
                      }}
                      className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors sm:px-3 sm:py-1.5 sm:text-xs ${
                        battleMode === 'LOCAL_2P'
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      2P Duel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        gameAudio.playUiClick();
                        setBattleMode('ONLINE_MABAR');
                        setDrawer('MABAR');
                      }}
                      className={`flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors sm:px-3 sm:py-1.5 sm:text-xs ${
                        battleMode === 'ONLINE_MABAR'
                          ? 'bg-sky-500 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <Radio className="h-3 w-3" />
                      <span>Mabar</span>
                    </button>
                  </div>

                  {battleMode === 'VS_AI' && (
                    <select
                      aria-label="AI Difficulty"
                      value={aiDifficulty}
                      onChange={(e) => {
                        gameAudio.playUiClick();
                        setAiDifficulty(e.target.value as AiDifficulty);
                      }}
                      className="h-8 rounded-lg border border-slate-700/80 bg-[#0d1018]/90 px-2 text-[11px] font-semibold text-slate-200 focus-visible:outline-2 focus-visible:outline-amber-400 sm:h-9 sm:px-3 sm:text-xs"
                    >
                      <option value="Acolyte">AI: Acolyte</option>
                      <option value="Warlord">AI: Warlord</option>
                      <option value="Dragon King">AI: Dragon King</option>
                    </select>
                  )}

                  {battleMode !== 'ONLINE_MABAR' ? (
                    <select
                      aria-label="Challenger"
                      value={opponentCharId}
                      onChange={(e) => {
                        gameAudio.playUiClick();
                        setOpponentCharId(e.target.value as CharacterId);
                      }}
                      className="h-8 rounded-lg border border-slate-700/80 bg-[#0d1018]/90 px-2 text-[11px] font-semibold text-slate-200 focus-visible:outline-2 focus-visible:outline-amber-400 sm:h-9 sm:px-3 sm:text-xs"
                    >
                      {CHARACTER_LIST.map((c) => (
                        <option key={c.id} value={c.id}>
                          vs {c.codeName}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        gameAudio.playUiClick();
                        setDrawer('MABAR');
                      }}
                      className="flex h-8 items-center gap-1.5 rounded-lg border border-sky-500/50 bg-[#0d1018]/90 px-2.5 text-[11px] font-semibold text-sky-300 hover:border-sky-400 sm:h-9 sm:px-3 sm:text-xs"
                    >
                      <Radio className="h-3.5 w-3.5" />
                      <span>
                        {mabarRoom
                          ? `Room ${mabarRoom.code} (${mabarRoom.p2 ? '2/2' : '1/2'})`
                          : 'Setup Room'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Right-Thumb Zone: Pulsing BATTLE CTA */}
              <div className="pointer-events-auto flex flex-col items-end gap-1.5">
                <button
                  type="button"
                  onClick={startMatch}
                  className="animate-battle-pulse min-h-[48px] min-w-[155px] whitespace-nowrap rounded-xl border border-amber-300/70 bg-gradient-to-r from-red-700 via-orange-600 to-amber-500 px-6 py-2.5 font-display text-lg font-extrabold tracking-widest text-white transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-amber-300 sm:min-h-[56px] sm:min-w-[210px] sm:px-9 sm:py-3.5 sm:text-xl"
                >
                  {battleMode === 'ONLINE_MABAR'
                    ? mabarReadyToStart
                      ? 'START DUEL'
                      : mabarRoom
                        ? 'MABAR ROOM'
                        : 'JOIN MABAR'
                    : profile.energy > 0
                      ? 'BATTLE'
                      : 'REFILL'}
                </button>
                <p className="text-[11px] text-slate-300 sm:text-xs">
                  {battleMode === 'ONLINE_MABAR'
                    ? mabarRoom?.p2
                      ? `${mabarRoom.p1.name} vs ${mabarRoom.p2.name}`
                      : 'Play HP vs HP / PC'
                    : '1 Energy · 5 Random 3D Arenas'}
                </p>
              </div>
            </div>

            {/* Bottom Navigation Dock */}
            <nav
              aria-label="Lobby sections"
              className="pointer-events-auto mx-auto flex w-full max-w-3xl items-center justify-center gap-2 sm:gap-3"
            >
              <button
                type="button"
                onClick={() => {
                  gameAudio.playUiClick();
                  setDrawer('CHARACTERS');
                }}
                className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700/80 bg-[#0d1018]/90 px-2.5 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:border-amber-500/70 hover:bg-[#161b28] sm:min-h-[44px] sm:gap-2 sm:px-3 sm:py-2.5 sm:text-sm"
              >
                <Users className="h-4 w-4 text-amber-400" />
                <span>Characters</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playUiClick();
                  setDrawer('ARSENAL');
                }}
                className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700/80 bg-[#0d1018]/90 px-2.5 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:border-amber-500/70 hover:bg-[#161b28] sm:min-h-[44px] sm:gap-2 sm:px-3 sm:py-2.5 sm:text-sm"
              >
                <Swords className="h-4 w-4 text-sky-400" />
                <span>Arsenal</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playUiClick();
                  setDrawer('SHOP');
                }}
                className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700/80 bg-[#0d1018]/90 px-2.5 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:border-amber-500/70 hover:bg-[#161b28] sm:min-h-[44px] sm:gap-2 sm:px-3 sm:py-2.5 sm:text-sm"
              >
                <ShoppingBag className="h-4 w-4 text-emerald-400" />
                <span>Shop</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playUiClick();
                  setDrawer('MISSIONS');
                }}
                className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700/80 bg-[#0d1018]/90 px-2.5 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:border-amber-500/70 hover:bg-[#161b28] sm:min-h-[44px] sm:gap-2 sm:px-3 sm:py-2.5 sm:text-sm"
              >
                <ScrollText className="h-4 w-4 text-orange-400" />
                <span>
                  Missions{unclaimedMissionsCount > 0 ? ` (${unclaimedMissionsCount})` : ''}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playUiClick();
                  setBattleMode('ONLINE_MABAR');
                  setDrawer('MABAR');
                }}
                className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-sky-500/40 bg-[#0d1018]/90 px-2.5 py-1.5 text-xs font-semibold text-sky-200 transition-colors hover:border-sky-400 hover:bg-[#161b28] sm:min-h-[44px] sm:gap-2 sm:px-3 sm:py-2.5 sm:text-sm"
              >
                <Radio className="h-4 w-4 text-sky-400" />
                <span>Mabar</span>
              </button>
            </nav>
          </div>

          <LobbyDrawers
            activeDrawer={drawer}
            profile={profile}
            mabarRoom={mabarRoom}
            mabarSlot={mabarSlot}
            mabarError={mabarError}
            mabarBusy={mabarBusy}
            mabarTransport={mabarTransport}
            onClose={() => setDrawer('NONE')}
            onSelectCharacter={(id) =>
              setProfile((p) => ({ ...p, selectedCharacterId: id }))
            }
            onUnlockCharacter={(id) => {
              const char = CHARACTERS[id];
              setProfile((p) => {
                if (p.gold < char.unlockCostGold || p.unlockedCharacters.includes(id)) return p;
                gameAudio.playRewardClaim();
                return {
                  ...p,
                  gold: p.gold - char.unlockCostGold,
                  unlockedCharacters: [...p.unlockedCharacters, id],
                  selectedCharacterId: id,
                };
              });
            }}
            onEquipWeapon={(id) =>
              setProfile((p) => ({ ...p, equippedWeaponId: id }))
            }
            onUnlockWeapon={(id: WeaponId) => {
              const w = WEAPONS[id];
              setProfile((p) => {
                if (p.unlockedWeapons.includes(id)) return p;
                if (w.unlockCostGems) {
                  if (p.gems < w.unlockCostGems) return p;
                  gameAudio.playRewardClaim();
                  return {
                    ...p,
                    gems: p.gems - w.unlockCostGems,
                    unlockedWeapons: [...p.unlockedWeapons, id],
                    equippedWeaponId: id,
                  };
                }
                if (p.gold < w.unlockCostGold) return p;
                gameAudio.playRewardClaim();
                return {
                  ...p,
                  gold: p.gold - w.unlockCostGold,
                  unlockedWeapons: [...p.unlockedWeapons, id],
                  equippedWeaponId: id,
                };
              });
            }}
            onClaimMission={(missionId) => {
              const def = DAILY_MISSIONS.find((m) => m.id === missionId);
              if (!def) return;
              setProfile((p) => {
                const st = p.missions[missionId];
                if (!st || st.claimed || st.progress < def.target) return p;
                gameAudio.playRewardClaim();
                return {
                  ...p,
                  gold: p.gold + def.rewardGold,
                  gems: p.gems + def.rewardGems,
                  missions: {
                    ...p.missions,
                    [missionId]: { ...st, claimed: true },
                  },
                };
              });
            }}
            onBuyEnergy={() => {
              setProfile((p) => {
                if (p.gold < 60 || p.energy >= p.maxEnergy) return p;
                gameAudio.playRewardClaim();
                return {
                  ...p,
                  gold: p.gold - 60,
                  energy: Math.min(p.maxEnergy, p.energy + 5),
                };
              });
            }}
            onBuyGoldChest={() => {
              setProfile((p) => {
                if (p.gems < 10) return p;
                gameAudio.playRewardClaim();
                return {
                  ...p,
                  gems: p.gems - 10,
                  gold: p.gold + 250,
                };
              });
            }}
            onCreateMabarRoom={(playerName) => {
              setMabarError(null);
              setMabarBusy(true);
              const trimmed = playerName.trim().slice(0, 20) || 'Commander';
              setProfile((p) => ({ ...p, playerName: trimmed }));
              multiplayerClient.createRoom(
                trimmed,
                profile.selectedCharacterId,
                profile.equippedWeaponId
              );
            }}
            onJoinMabarRoom={(code, playerName) => {
              setMabarError(null);
              setMabarBusy(true);
              const trimmed = playerName.trim().slice(0, 20) || 'Challenger';
              setProfile((p) => ({ ...p, playerName: trimmed }));
              multiplayerClient.joinRoom(
                code,
                trimmed,
                profile.selectedCharacterId,
                profile.equippedWeaponId
              );
            }}
            onStartMabarMatch={() => {
              if (mabarRoom && mabarRoom.p2 && mabarSlot === 'P1') {
                gameAudio.playBladeClink();
                multiplayerClient.startMatch();
              }
            }}
            onLeaveMabarRoom={() => {
              multiplayerClient.leaveRoom();
              setMabarRoom(null);
              setMabarSlot(null);
              setMabarError(null);
              setMabarBusy(false);
            }}
          />
        </>
      )}

      {screen === 'LOADING' && (
        <LoadingScreen
          p1CharId={activeBattleConfig.p1CharId}
          p2CharId={activeBattleConfig.p2CharId}
          mapId={activeBattleConfig.mapId}
          onReady={handleLoadingReady}
        />
      )}

      {screen === 'BATTLE' && (
        <BattleView
          key={battleSeed}
          config={activeBattleConfig}
          unlockedWeapons={profile.unlockedWeapons}
          mabarRoom={mabarRoom}
          isMuted={isMuted}
          onToggleMute={handleToggleMute}
          onCompleteSummary={handleMatchComplete}
          onRestart={handleBattleRestart}
          onExitToLobby={() => {
            if (battleMode === 'ONLINE_MABAR') {
              multiplayerClient.endMatch();
            }
            setScreen('LOBBY');
          }}
        />
      )}

      <OfflineIndicator />
    </main>
  );
}
