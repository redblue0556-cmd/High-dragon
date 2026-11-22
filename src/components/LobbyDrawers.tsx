import { useState } from 'react';
import {
  Check,
  Coins,
  Copy,
  Flame,
  Gem,
  Lock,
  LogOut,
  Radio,
  Server,
  Shield,
  Sparkles,
  Swords,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { gameAudio } from '../game/audio';
import { CHARACTER_LIST, DAILY_MISSIONS, WEAPON_LIST } from '../game/catalog';
import { multiplayerClient, TransportMode } from '../game/multiplayer';
import {
  CharacterId,
  LobbyDrawer,
  PlayerProfile,
  RoomSnapshot,
  WeaponCategory,
  WeaponId,
} from '../game/types';
import { CharacterPortrait } from './CharacterPortrait';
import { WeaponPreviewCanvas } from './WeaponPreviewCanvas';

interface LobbyDrawersProps {
  activeDrawer: LobbyDrawer;
  profile: PlayerProfile;
  mabarRoom: RoomSnapshot | null;
  mabarSlot: 'P1' | 'P2' | null;
  mabarError: string | null;
  mabarBusy?: boolean;
  mabarTransport?: TransportMode;
  onClose: () => void;
  onSelectCharacter: (id: CharacterId) => void;
  onUnlockCharacter: (id: CharacterId) => void;
  onEquipWeapon: (id: WeaponId) => void;
  onUnlockWeapon: (id: WeaponId) => void;
  onClaimMission: (missionId: string) => void;
  onBuyEnergy: () => void;
  onBuyGoldChest: () => void;
  onCreateMabarRoom: (playerName: string) => void;
  onJoinMabarRoom: (code: string, playerName: string) => void;
  onStartMabarMatch: () => void;
  onLeaveMabarRoom: () => void;
}

export function LobbyDrawers({
  activeDrawer,
  profile,
  mabarRoom,
  mabarSlot,
  mabarError,
  mabarBusy = false,
  mabarTransport = 'idle',
  onClose,
  onSelectCharacter,
  onUnlockCharacter,
  onEquipWeapon,
  onUnlockWeapon,
  onClaimMission,
  onBuyEnergy,
  onBuyGoldChest,
  onCreateMabarRoom,
  onJoinMabarRoom,
  onStartMabarMatch,
  onLeaveMabarRoom,
}: LobbyDrawersProps) {
  const [weaponFilter, setWeaponFilter] = useState<'All' | WeaponCategory>('All');
  const [shopFilter, setShopFilter] = useState<'All' | WeaponCategory>('All');
  const [joinCode, setJoinCode] = useState('');
  const [playerNameInput, setPlayerNameInput] = useState(profile.playerName || 'Commander');
  const [copiedLink, setCopiedLink] = useState(false);
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [serverUrlInput, setServerUrlInput] = useState(() =>
    multiplayerClient.getConfiguredServerOrigin()
  );
  const [serverTestResult, setServerTestResult] = useState<string | null>(null);

  if (activeDrawer === 'NONE') return null;

  const filteredWeapons =
    weaponFilter === 'All'
      ? WEAPON_LIST
      : WEAPON_LIST.filter((w) => w.category === weaponFilter);

  const lockedShopWeapons = WEAPON_LIST.filter((w) => !profile.unlockedWeapons.includes(w.id));
  const shopWeapons =
    shopFilter === 'All'
      ? lockedShopWeapons
      : lockedShopWeapons.filter((w) => w.category === shopFilter);

  const drawerTitle =
    activeDrawer === 'CHARACTERS'
      ? `Fighter Roster (${CHARACTER_LIST.length} Fighters)`
      : activeDrawer === 'ARSENAL'
        ? `Weapons & Arsenal (${WEAPON_LIST.length} Designs)`
        : activeDrawer === 'SHOP'
          ? 'Dragon Spire Armory & Shop'
          : activeDrawer === 'MABAR'
            ? 'Mabar Online · Cross-Device Room'
            : 'Daily Missions';

  const copyInviteLink = async (code: string) => {
    const baseOrigin = multiplayerClient.getConfiguredServerOrigin();
    const shareUrl = `${baseOrigin}/?room=${code}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      setCopiedLink(false);
    }
  };

  const testMabarServer = async (targetOrigin: string) => {
    const normalized = multiplayerClient.setCustomServerOrigin(targetOrigin);
    setServerUrlInput(normalized);
    setServerTestResult('Menguji koneksi...');
    try {
      const res = await fetch(`${normalized}/api/health`);
      if (!res.ok) {
        setServerTestResult(`Gagal (${res.status}) dari ${normalized}`);
        return;
      }
      const data = (await res.json()) as { ok?: boolean; activeRooms?: number };
      if (data.ok) {
        setServerTestResult(`Server Aktif · ${data.activeRooms ?? 0} room online`);
      } else {
        setServerTestResult('Respon server tidak valid.');
      }
    } catch {
      setServerTestResult(`Tidak dapat terhubung ke ${normalized}`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-end bg-black/65 p-2 sm:p-4 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={drawerTitle}
    >
      <div className="flex h-full max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-700/80 bg-[#10131b] shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5 sm:px-6 sm:py-4">
          <div>
            <h2 className="font-display text-lg font-bold tracking-wide text-slate-100 sm:text-xl">
              {drawerTitle}
            </h2>
            <p className="text-xs text-slate-400">
              <span className="font-mono-num text-amber-400">{profile.gold} Gold</span>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span className="font-mono-num text-sky-400">{profile.gems} Gems</span>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span className="font-mono-num text-emerald-400">
                {profile.energy}/{profile.maxEnergy} Energy
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              gameAudio.playUiClick();
              onClose();
            }}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 transition-colors hover:border-amber-500/60 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400"
            aria-label="Close panel"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="dragon-scroll flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
          {activeDrawer === 'CHARACTERS' && (
            <div className="grid gap-3 sm:grid-cols-2">
              {CHARACTER_LIST.map((char) => {
                const isUnlocked = profile.unlockedCharacters.includes(char.id);
                const isSelected = profile.selectedCharacterId === char.id;
                const canAfford = profile.gold >= char.unlockCostGold;

                return (
                  <div
                    key={char.id}
                    className={`flex flex-col justify-between gap-3 rounded-lg border p-3.5 transition-colors ${
                      isSelected
                        ? 'border-amber-500/70 bg-amber-950/15'
                        : 'border-slate-800 bg-[#141822]'
                    }`}
                  >
                    <div className="flex gap-3">
                      <CharacterPortrait
                        charId={char.id}
                        className="h-20 w-20 shrink-0 rounded-lg border border-slate-700"
                      />

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-baseline gap-1.5">
                          <h3 className="font-display text-base font-bold text-white">
                            {char.codeName}
                          </h3>
                          <span className="text-[11px] font-medium text-amber-400">
                            {char.title}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400">
                          <span className="font-mono-num text-slate-200">{char.maxHp} HP</span>
                          <span className="mx-1" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-emerald-400">{char.elementBonus}</span>
                        </p>
                        <p className="line-clamp-2 text-xs leading-relaxed text-slate-300">
                          {char.description}
                        </p>
                      </div>
                    </div>

                    {isUnlocked ? (
                      <button
                        type="button"
                        onClick={() => {
                          gameAudio.playBladeClink();
                          onSelectCharacter(char.id);
                        }}
                        className={`min-h-[40px] w-full whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          isSelected
                            ? 'bg-amber-500 text-slate-950'
                            : 'border border-slate-700 bg-slate-800 text-slate-100 hover:border-amber-500/60 hover:bg-slate-700'
                        }`}
                      >
                        {isSelected ? 'Selected Fighter' : 'Select Fighter'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => onUnlockCharacter(char.id)}
                        className={`flex min-h-[40px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          canAfford
                            ? 'bg-amber-600 text-white hover:bg-amber-500'
                            : 'cursor-not-allowed border border-slate-800 bg-slate-900 text-slate-500'
                        }`}
                      >
                        <Lock className="h-3.5 w-3.5" />
                        <span className="font-mono-num">Unlock · {char.unlockCostGold} Gold</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {activeDrawer === 'ARSENAL' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1.5 rounded-lg border border-slate-800 bg-[#0b0d13] p-1">
                {(['All', 'Bladed', 'Firearm', 'Mystical'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      gameAudio.playUiClick();
                      setWeaponFilter(cat);
                    }}
                    className={`flex-1 whitespace-nowrap rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                      weaponFilter === cat
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {filteredWeapons.map((w) => {
                  const isUnlocked = profile.unlockedWeapons.includes(w.id);
                  const isEquipped = profile.equippedWeaponId === w.id;
                  const usesGems = Boolean(w.unlockCostGems);
                  const canAfford = usesGems
                    ? profile.gems >= (w.unlockCostGems ?? 0)
                    : profile.gold >= w.unlockCostGold;

                  return (
                    <div
                      key={w.id}
                      className={`flex flex-col justify-between gap-3 rounded-lg border p-3.5 ${
                        isEquipped
                          ? 'border-amber-500/70 bg-amber-950/15'
                          : 'border-slate-800 bg-[#141822]'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <WeaponPreviewCanvas weaponId={w.id} size={64} />

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-1.5">
                            {w.category === 'Bladed' ? (
                              <Swords className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                            ) : w.category === 'Firearm' ? (
                              <Zap className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                            ) : (
                              <Flame className="h-3.5 w-3.5 shrink-0 text-orange-400" />
                            )}
                            <h3 className="truncate font-display text-sm font-bold text-white">
                              {w.name}
                            </h3>
                          </div>

                          <p className="text-[11px] text-slate-400">
                            <span className="font-mono-num text-amber-300">DMG {w.damage}</span>
                            <span className="mx-1" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono-num text-slate-300">
                              {w.blastRadius > 0 ? `Blast ${w.blastRadius}` : 'Precision'}
                            </span>
                            {w.bounces > 0 && (
                              <>
                                <span className="mx-1">·</span>
                                <span className="text-sky-400">{w.bounces}x Bounce</span>
                              </>
                            )}
                            {w.dotType && (
                              <>
                                <span className="mx-1">·</span>
                                <span className="text-emerald-400">
                                  {w.dotType === 'poison' ? 'Poison' : 'Burn'}
                                </span>
                              </>
                            )}
                          </p>

                          <p className="line-clamp-2 text-xs text-slate-300">{w.description}</p>
                        </div>
                      </div>

                      {isUnlocked ? (
                        <button
                          type="button"
                          onClick={() => {
                            gameAudio.playBladeClink();
                            onEquipWeapon(w.id);
                          }}
                          className={`min-h-[40px] w-full whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                            isEquipped
                              ? 'bg-amber-500 text-slate-950'
                              : 'border border-slate-700 bg-slate-800 text-slate-100 hover:border-amber-500/60'
                          }`}
                        >
                          {isEquipped ? 'Equipped' : 'Equip Weapon'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => onUnlockWeapon(w.id)}
                          className={`flex min-h-[40px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                            canAfford
                              ? 'bg-amber-600 text-white hover:bg-amber-500'
                              : 'cursor-not-allowed border border-slate-800 bg-slate-900 text-slate-500'
                          }`}
                        >
                          <Lock className="h-3.5 w-3.5" />
                          <span className="font-mono-num">
                            {usesGems ? `${w.unlockCostGems} Gems` : `${w.unlockCostGold} Gold`}
                          </span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeDrawer === 'SHOP' && (
            <div className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-800 bg-[#141822] p-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-emerald-400">
                      <Zap className="h-4 w-4" />
                      <h3 className="font-display text-sm font-bold text-white">
                        Dragonfire Stamina Tonic
                      </h3>
                    </div>
                    <p className="text-xs text-slate-300">
                      Restores +5 Battle Energy immediately for continuous duels.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={profile.gold < 60 || profile.energy >= profile.maxEnergy}
                    onClick={onBuyEnergy}
                    className={`min-h-[40px] whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                      profile.gold >= 60 && profile.energy < profile.maxEnergy
                        ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                        : 'cursor-not-allowed border border-slate-800 bg-slate-900 text-slate-500'
                    }`}
                  >
                    {profile.energy >= profile.maxEnergy ? 'Energy Full' : 'Refill (+5) · 60 Gold'}
                  </button>
                </div>

                <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-800 bg-[#141822] p-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-amber-400">
                      <Coins className="h-4 w-4" />
                      <h3 className="font-display text-sm font-bold text-white">
                        Imperial Gold Satchel
                      </h3>
                    </div>
                    <p className="text-xs text-slate-300">
                      Exchange 10 Dragon Gems for 250 Gold Coins to unlock fighters &amp; weapons.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={profile.gems < 10}
                    onClick={onBuyGoldChest}
                    className={`min-h-[40px] whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                      profile.gems >= 10
                        ? 'bg-amber-600 text-white hover:bg-amber-500'
                        : 'cursor-not-allowed border border-slate-800 bg-slate-900 text-slate-500'
                    }`}
                  >
                    Trade 10 Gems · +250 Gold
                  </button>
                </div>
              </div>

              {/* Shop Weapon Showcase with Live Weapon Shape Previews */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold tracking-wider text-slate-200">
                    Weapon Forge Showcase ({shopWeapons.length} Available)
                  </h3>
                  <div className="flex gap-1 rounded-lg border border-slate-800 bg-[#0b0d13] p-0.5">
                    {(['All', 'Bladed', 'Firearm', 'Mystical'] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setShopFilter(cat)}
                        className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
                          shopFilter === cat
                            ? 'bg-amber-500 text-slate-950'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                {shopWeapons.length === 0 ? (
                  <div className="rounded-lg border border-slate-800 bg-[#141822] p-5 text-sm text-slate-300">
                    All weapons in this category are already forged and unlocked in your Arsenal!
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {shopWeapons.map((w) => {
                      const usesGems = Boolean(w.unlockCostGems);
                      const canAfford = usesGems
                        ? profile.gems >= (w.unlockCostGems ?? 0)
                        : profile.gold >= w.unlockCostGold;
                      return (
                        <div
                          key={w.id}
                          className="flex flex-col justify-between gap-3 rounded-lg border border-slate-800 bg-[#141822] p-3.5"
                        >
                          <div className="flex items-start gap-3">
                            <WeaponPreviewCanvas weaponId={w.id} size={74} />
                            <div className="min-w-0 flex-1 space-y-1">
                              <p className="truncate font-display text-sm font-bold text-white">
                                {w.name}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {w.category}
                                <span className="mx-1">·</span>
                                <span className="font-mono-num text-amber-300">DMG {w.damage}</span>
                                {w.blastRadius > 0 && (
                                  <>
                                    <span className="mx-1">·</span>
                                    <span className="text-sky-300">Blast {w.blastRadius}</span>
                                  </>
                                )}
                              </p>
                              <p className="line-clamp-2 text-xs text-slate-300">
                                {w.description}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => onUnlockWeapon(w.id)}
                            className={`flex min-h-[40px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-4 py-2 text-xs font-semibold ${
                              canAfford
                                ? 'bg-amber-600 text-white hover:bg-amber-500'
                                : 'cursor-not-allowed border border-slate-800 bg-slate-900 text-slate-500'
                            }`}
                          >
                            {usesGems ? (
                              <Gem className="h-3.5 w-3.5" />
                            ) : (
                              <Coins className="h-3.5 w-3.5" />
                            )}
                            <span className="font-mono-num">
                              Buy · {usesGems ? `${w.unlockCostGems} Gems` : `${w.unlockCostGold} Gold`}
                            </span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeDrawer === 'MISSIONS' && (
            <div className="space-y-4">
              {DAILY_MISSIONS.map((m) => {
                const state = profile.missions[m.id] ?? { id: m.id, progress: 0, claimed: false };
                const pct = Math.min(100, Math.round((state.progress / m.target) * 100));
                const ready = state.progress >= m.target && !state.claimed;

                return (
                  <div
                    key={m.id}
                    className="flex flex-col justify-between gap-4 rounded-lg border border-slate-800 bg-[#141822] p-4 sm:flex-row sm:items-center"
                  >
                    <div className="flex-1 space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="text-sm font-semibold text-white">{m.title}</h3>
                        <span className="font-mono-num text-xs text-slate-400">
                          {state.progress}/{m.target}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-amber-600 to-amber-400 transition-[width]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="text-xs text-slate-400">
                        Reward: <span className="font-mono-num text-amber-400">{m.rewardGold} Gold</span>
                        <span className="mx-1.5">·</span>
                        <span className="font-mono-num text-sky-400">{m.rewardGems} Gems</span>
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={!ready}
                      onClick={() => onClaimMission(m.id)}
                      className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                        state.claimed
                          ? 'border border-slate-800 bg-slate-900 text-emerald-400'
                          : ready
                            ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                            : 'cursor-not-allowed border border-slate-800 bg-slate-900 text-slate-500'
                      }`}
                    >
                      {state.claimed ? (
                        <>
                          <Check className="h-4 w-4" />
                          <span>Claimed</span>
                        </>
                      ) : ready ? (
                        <>
                          <Sparkles className="h-4 w-4" />
                          <span>Claim</span>
                        </>
                      ) : (
                        <>
                          <Shield className="h-4 w-4" />
                          <span>In Progress</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}

              <div className="rounded-lg border border-slate-800/80 bg-[#0b0d13] p-4 text-xs text-slate-400">
                Career Record ·{' '}
                <span className="font-mono-num text-slate-200">{profile.stats.wins} Wins</span>
                <span className="mx-1.5">·</span>
                <span className="font-mono-num text-slate-200">
                  {profile.stats.headshots} Headshots
                </span>
                <span className="mx-1.5">·</span>
                <span className="font-mono-num text-slate-200">
                  {profile.stats.bestHitDistance}m Best Hit
                </span>
              </div>
            </div>
          )}

          {activeDrawer === 'MABAR' && (
            <div className="space-y-5">
              {!mabarRoom ? (
                <div className="space-y-4">
                  <div className="rounded-lg border border-slate-800 bg-[#141822] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-amber-400">
                        <Radio className="h-4 w-4" />
                        <h3 className="font-display text-sm font-bold text-white">
                          Cross-Device Mabar (HP vs HP / Laptop / PC)
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowServerConfig((v) => !v)}
                        className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#0b0d13] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-amber-400 hover:text-white"
                      >
                        <Server className="h-3 w-3 text-sky-400" />
                        <span>Server</span>
                      </button>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-300">
                      Buat room untuk mendapatkan kode 5 huruf, atau masukkan kode temanmu untuk bermain real-time di perangkat berbeda.
                    </p>

                    {showServerConfig && (
                      <div className="space-y-2 rounded-lg border border-slate-700/80 bg-[#0b0d13] p-3">
                        <div className="flex items-center justify-between text-[11px] text-slate-400">
                          <span>Mabar Server URL (untuk APK / lintas jaringan)</span>
                          <button
                            type="button"
                            onClick={() => {
                              const def = multiplayerClient.setCustomServerOrigin('');
                              setServerUrlInput(def);
                              setServerTestResult(null);
                            }}
                            className="text-amber-400 hover:underline"
                          >
                            Reset Default
                          </button>
                        </div>
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <input
                            type="text"
                            value={serverUrlInput}
                            onChange={(e) => setServerUrlInput(e.target.value)}
                            placeholder="https://ais-pre-...run.app"
                            className="h-9 flex-1 rounded-md border border-slate-700 bg-[#141822] px-2.5 text-xs text-white focus:border-amber-400 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => void testMabarServer(serverUrlInput)}
                            className="h-9 shrink-0 rounded-md border border-sky-500/50 bg-sky-500/15 px-3 text-xs font-semibold text-sky-300 hover:bg-sky-500/25"
                          >
                            Simpan &amp; Tes
                          </button>
                        </div>
                        {serverTestResult && (
                          <p className="text-[11px] text-slate-300">{serverTestResult}</p>
                        )}
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <label htmlFor="mabar-name" className="block text-xs font-medium text-slate-400">
                        Your Fighter Nickname
                      </label>
                      <input
                        id="mabar-name"
                        type="text"
                        maxLength={20}
                        value={playerNameInput}
                        onChange={(e) => setPlayerNameInput(e.target.value)}
                        placeholder="Commander"
                        className="h-10 w-full rounded-lg border border-slate-700 bg-[#0b0d13] px-3 text-sm text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  {mabarError && (
                    <div className="rounded-lg border border-rose-500/50 bg-rose-950/30 px-4 py-2.5 text-xs text-rose-200">
                      {mabarError}
                    </div>
                  )}

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-800 bg-[#141822] p-4">
                      <div>
                        <h4 className="font-display text-sm font-bold text-white">Host Room (Player 1)</h4>
                        <p className="mt-1 text-xs text-slate-400">
                          Buat room baru &amp; bagikan link atau kode ke temanmu.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={mabarBusy}
                        onClick={() => {
                          gameAudio.playUiClick();
                          onCreateMabarRoom(playerNameInput.trim() || 'Player 1');
                        }}
                        className={`min-h-[44px] w-full rounded-lg px-4 py-2 text-sm font-bold ${
                          mabarBusy
                            ? 'cursor-wait bg-amber-500/60 text-slate-950'
                            : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                        }`}
                      >
                        {mabarBusy ? 'Menghubungkan Server...' : 'Create Mabar Room'}
                      </button>
                    </div>

                    <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-800 bg-[#141822] p-4">
                      <div className="space-y-2">
                        <h4 className="font-display text-sm font-bold text-white">Join Room (Player 2)</h4>
                        <input
                          type="text"
                          maxLength={6}
                          value={joinCode}
                          onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                          placeholder="Kode Room (misal K7X2P)"
                          className="font-mono-num h-10 w-full rounded-lg border border-slate-700 bg-[#0b0d13] px-3 text-sm uppercase tracking-widest text-white focus:border-amber-400 focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={mabarBusy || joinCode.trim().length < 4}
                        onClick={() => {
                          gameAudio.playUiClick();
                          onJoinMabarRoom(joinCode.trim(), playerNameInput.trim() || 'Player 2');
                        }}
                        className={`min-h-[44px] w-full rounded-lg px-4 py-2 text-sm font-bold ${
                          !mabarBusy && joinCode.trim().length >= 4
                            ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                            : 'cursor-not-allowed border border-slate-800 bg-slate-900 text-slate-500'
                        }`}
                      >
                        {mabarBusy ? 'Menghubungkan...' : 'Join Room'}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-950/15 p-4">
                    <div>
                      <p className="text-xs text-slate-400">
                        Room Code · You are {mabarSlot} ·{' '}
                        <span className="text-emerald-400">
                          {mabarTransport === 'http' ? 'HTTP Relay' : 'WebSocket Live'}
                        </span>
                      </p>
                      <p className="font-mono-num text-2xl font-extrabold tracking-widest text-amber-400">
                        {mabarRoom.code}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => copyInviteLink(mabarRoom.code)}
                        className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:border-amber-400"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>{copiedLink ? 'Copied Link!' : 'Copy Invite Link'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={onLeaveMabarRoom}
                        className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-rose-800/60 bg-rose-950/30 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-900/40"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>Leave</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {/* P1 Slot */}
                    <div className="flex items-center gap-3 rounded-lg border border-slate-800 bg-[#141822] p-3.5">
                      <CharacterPortrait
                        charId={mabarRoom.p1.charId}
                        className="h-14 w-14 shrink-0 rounded-lg border border-amber-500/50"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-display text-sm font-bold text-white">
                          {mabarRoom.p1.name} (P1)
                        </p>
                        <p className="text-xs text-slate-400">
                          {mabarRoom.p1.charId} · {mabarRoom.p1.connected ? 'Connected' : 'Offline'}
                        </p>
                      </div>
                    </div>

                    {/* P2 Slot */}
                    <div className="flex items-center gap-3 rounded-lg border border-slate-800 bg-[#141822] p-3.5">
                      {mabarRoom.p2 ? (
                        <>
                          <CharacterPortrait
                            charId={mabarRoom.p2.charId}
                            className="h-14 w-14 shrink-0 rounded-lg border border-sky-500/50"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-display text-sm font-bold text-white">
                              {mabarRoom.p2.name} (P2)
                            </p>
                            <p className="text-xs text-slate-400">
                              {mabarRoom.p2.charId} · {mabarRoom.p2.connected ? 'Connected' : 'Offline'}
                            </p>
                          </div>
                        </>
                      ) : (
                        <div className="flex w-full items-center gap-2 text-xs text-slate-400">
                          <Users className="h-4 w-4 text-slate-500" />
                          <span>Menunggu teman bergabung dengan kode {mabarRoom.code}...</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {mabarSlot === 'P1' ? (
                    <button
                      type="button"
                      disabled={!mabarRoom.p2 || !mabarRoom.p2.connected}
                      onClick={() => {
                        gameAudio.playBladeClink();
                        onStartMabarMatch();
                      }}
                      className={`min-h-[48px] w-full rounded-xl font-display text-base font-extrabold tracking-widest ${
                        mabarRoom.p2 && mabarRoom.p2.connected
                          ? 'bg-gradient-to-r from-red-700 via-orange-600 to-amber-500 text-white hover:brightness-110'
                          : 'cursor-not-allowed border border-slate-800 bg-slate-900 text-slate-500'
                      }`}
                    >
                      {mabarRoom.p2 ? 'START MABAR DUEL' : 'WAITING FOR PLAYER 2...'}
                    </button>
                  ) : (
                    <div className="rounded-lg border border-slate-800 bg-[#0b0d13] p-4 text-center text-xs text-slate-300">
                      Terhubung sebagai Player 2! Kamu dapat ganti karakter atau senjata di lobi sambil menunggu Host memulai duel.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
