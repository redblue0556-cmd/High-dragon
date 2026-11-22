import { DAILY_MISSIONS } from './catalog';
import { BattleSummary, CharacterId, PlayerProfile, WeaponId } from './types';

const STORAGE_KEY = 'project_high_dragon_profile_v1';
const ENERGY_REGEN_MS = 180_000; // 1 energy every 3 minutes

function buildInitialMissions(): PlayerProfile['missions'] {
  const out: PlayerProfile['missions'] = {};
  for (const m of DAILY_MISSIONS) {
    out[m.id] = { id: m.id, progress: 0, claimed: false };
  }
  return out;
}

export function createDefaultProfile(): PlayerProfile {
  return {
    playerName: 'Commander',
    gold: 480,
    gems: 30,
    energy: 10,
    maxEnergy: 10,
    lastEnergyTimestamp: Date.now(),
    selectedCharacterId: 'viper',
    equippedWeaponId: 'tactical_knife',
    unlockedCharacters: ['viper', 'ironclad'],
    unlockedWeapons: ['tactical_knife', 'plasma_grenade', 'dragon_fireball'],
    missions: buildInitialMissions(),
    stats: {
      wins: 0,
      matches: 0,
      headshots: 0,
      destructiblesBroken: 0,
      bestHitDistance: 0,
    },
  };
}

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProfile();
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const base = createDefaultProfile();
    const merged: PlayerProfile = {
      ...base,
      ...parsed,
      missions: { ...base.missions, ...(parsed.missions ?? {}) },
      stats: { ...base.stats, ...(parsed.stats ?? {}) },
      unlockedCharacters:
        Array.isArray(parsed.unlockedCharacters) && parsed.unlockedCharacters.length > 0
          ? (parsed.unlockedCharacters as CharacterId[])
          : base.unlockedCharacters,
      unlockedWeapons:
        Array.isArray(parsed.unlockedWeapons) && parsed.unlockedWeapons.length > 0
          ? (parsed.unlockedWeapons as WeaponId[])
          : base.unlockedWeapons,
    };

    // Apply passive energy regeneration
    const now = Date.now();
    if (merged.energy < merged.maxEnergy && merged.lastEnergyTimestamp) {
      const elapsed = now - merged.lastEnergyTimestamp;
      const gained = Math.floor(elapsed / ENERGY_REGEN_MS);
      if (gained > 0) {
        merged.energy = Math.min(merged.maxEnergy, merged.energy + gained);
        merged.lastEnergyTimestamp = now;
      }
    }
    return merged;
  } catch {
    return createDefaultProfile();
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function applyBattleSummaryToProfile(
  profile: PlayerProfile,
  summary: BattleSummary,
  localSlot: 'P1' | 'P2' = 'P1'
): PlayerProfile {
  const isWin = summary.winner === localSlot;
  const nextMissions = { ...profile.missions };

  const myHeadshots =
    localSlot === 'P2' ? (summary.p2Headshots ?? 0) : summary.p1Headshots;
  const myDistance =
    localSlot === 'P2' ? (summary.p2MaxDistanceMeters ?? 0) : summary.maxDistanceMeters;

  for (const def of DAILY_MISSIONS) {
    const current = nextMissions[def.id] ?? { id: def.id, progress: 0, claimed: false };
    let add = 0;
    if (def.metric === 'wins' && isWin) add = 1;
    if (def.metric === 'headshots') add = myHeadshots;
    if (def.metric === 'destructibles') add = summary.destructiblesBroken;
    if (def.metric === 'longshots' && myDistance >= 35) add = 1;
    nextMissions[def.id] = {
      ...current,
      progress: Math.min(def.target, current.progress + add),
    };
  }

  return {
    ...profile,
    gold: profile.gold + summary.earnedGold,
    gems: profile.gems + summary.earnedGems,
    missions: nextMissions,
    stats: {
      wins: profile.stats.wins + (isWin ? 1 : 0),
      matches: profile.stats.matches + 1,
      headshots: profile.stats.headshots + myHeadshots,
      destructiblesBroken: profile.stats.destructiblesBroken + summary.destructiblesBroken,
      bestHitDistance: Math.max(profile.stats.bestHitDistance, myDistance),
    },
  };
}
