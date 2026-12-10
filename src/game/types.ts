export type CharacterId =
  | 'viper'
  | 'ironclad'
  | 'ignis'
  | 'frostbite'
  | 'volt'
  | 'valkyrie'
  | 'reaper'
  | 'titan'
  | 'kunoichi'
  | 'chronos'
  | 'blight'
  | 'corsair'
  | 'kenshin'
  | 'specter'
  | 'drakon';

export type WeaponCategory = 'Bladed' | 'Firearm' | 'Mystical';

export type WeaponThrowStyle = 'spear' | 'knife' | 'heavy' | 'ordnance' | 'aura';

export type WeaponId =
  | 'tactical_knife'
  | 'venom_kunai'
  | 'obsidian_axe'
  | 'plasma_grenade'
  | 'mini_rocket'
  | 'laser_bolt'
  | 'dragon_fireball'
  | 'void_orb'
  // +20 New Weapons
  | 'shuriken_star'
  | 'crimson_chakram'
  | 'frost_katana'
  | 'shadow_scythe'
  | 'golden_spear'
  | 'twin_fangs'
  | 'saw_cleaver'
  | 'magma_mortar'
  | 'cryo_cannon'
  | 'railgun_slug'
  | 'cluster_bomb'
  | 'tesla_coil'
  | 'flintlock_shot'
  | 'acid_flask'
  | 'phoenix_feather'
  | 'meteor_shard'
  | 'frost_lance'
  | 'lightning_trident'
  | 'chrono_disc'
  | 'hellfire_skull';

export type ScreenMode = 'LOBBY' | 'LOADING' | 'BATTLE';

export type BattleMode = 'VS_AI' | 'LOCAL_2P' | 'ONLINE_MABAR';

export type AiDifficulty = 'Acolyte' | 'Warlord' | 'Dragon King';

export type MapId = 'volcanic_maw' | 'glacial_spire' | 'desert_oasis';

export type HurtReactionKind = 'none' | 'stagger' | 'knockdown' | 'salto';

export type LobbyDrawer = 'NONE' | 'CHARACTERS' | 'ARSENAL' | 'SHOP' | 'MISSIONS' | 'MABAR';

export interface CharacterVisualConfig {
  primary: string;
  secondary: string;
  accent: string;
  skin: string;
  trim: string;
  headgear:
    | 'hood_mask'
    | 'exosuit_visor'
    | 'dragon_horns'
    | 'cryo_crown'
    | 'storm_helm'
    | 'winged_helm'
    | 'skull_hood'
    | 'golem_crest'
    | 'kitsune_mask'
    | 'astral_halo'
    | 'plague_beak'
    | 'pirate_tricorne'
    | 'ronin_kasa'
    | 'cyber_monocle'
    | 'abyssal_horns';
  cloakStyle: 'none' | 'crimson' | 'ice' | 'wings' | 'shadow' | 'ribbons' | 'astral' | 'void_wings';
  bulk: number;
  hover?: boolean;
}

export interface CharacterDef {
  id: CharacterId;
  codeName: string;
  title: string;
  role: string;
  description: string;
  signatureWeaponId: WeaponId;
  maxHp: number;
  critMultiplier: number;
  elementBonus: string;
  accentHex: string;
  secondaryHex: string;
  unlockCostGold: number;
  portraitUrl?: string;
  visual: CharacterVisualConfig;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  category: WeaponCategory;
  description: string;
  damage: number;
  blastRadius: number;
  gravityScale: number;
  windFactor: number;
  speedMultiplier: number;
  spinRate: number;
  bounces: number;
  destructPower: number;
  dotType?: 'poison' | 'burn';
  dotDamage?: number;
  trailColor: string;
  coreColor: string;
  unlockCostGold: number;
  unlockCostGems?: number;
}

export interface MissionDef {
  id: string;
  title: string;
  target: number;
  rewardGold: number;
  rewardGems: number;
  metric: 'wins' | 'headshots' | 'destructibles' | 'longshots';
}

export interface MissionProgress {
  id: string;
  progress: number;
  claimed: boolean;
}

export interface PlayerProfile {
  playerName: string;
  gold: number;
  gems: number;
  energy: number;
  maxEnergy: number;
  lastEnergyTimestamp: number;
  selectedCharacterId: CharacterId;
  equippedWeaponId: WeaponId;
  unlockedCharacters: CharacterId[];
  unlockedWeapons: WeaponId[];
  missions: Record<string, MissionProgress>;
  stats: {
    wins: number;
    matches: number;
    headshots: number;
    destructiblesBroken: number;
    bestHitDistance: number;
  };
}

export interface BattleSummary {
  winner: 'P1' | 'P2';
  p1CharacterId: CharacterId;
  p2CharacterId: CharacterId;
  roundsPlayed: number;
  p1DamageDealt: number;
  p2DamageDealt: number;
  p1Headshots: number;
  p2Headshots?: number;
  p1ShotsHit: number;
  p1ShotsFired: number;
  destructiblesBroken: number;
  maxDistanceMeters: number;
  p2MaxDistanceMeters?: number;
  earnedGold: number;
  earnedGems: number;
}

export interface BattleHudSnapshot {
  turn: 'P1' | 'P2';
  phase:
    | 'AIM'
    | 'AI_THINKING'
    | 'REMOTE_WAIT'
    | 'THROW_WINDUP'
    | 'PROJECTILE'
    | 'EFFECT_WAIT'
    | 'FINISHER_SLOWMO'
    | 'FINISHED';
  round: number;
  wind: number;
  mapId: MapId;
  p1Hp: number;
  p1MaxHp: number;
  p1WeaponId: WeaponId;
  p1Combo: number;
  p1StepsLeft: number;
  p1LastShot: { angleDeg: number; powerPct: number } | null;
  p1DotTurns: { type: 'poison' | 'burn'; turns: number } | null;
  p2Hp: number;
  p2MaxHp: number;
  p2WeaponId: WeaponId;
  p2Combo: number;
  p2StepsLeft: number;
  p2LastShot: { angleDeg: number; powerPct: number } | null;
  p2DotTurns: { type: 'poison' | 'burn'; turns: number } | null;
  aimPreview: { angleDeg: number; powerPct: number; active: boolean };
  isPaused: boolean;
  bannerText: string | null;
}

export interface RoomPlayerInfo {
  slot: 'P1' | 'P2';
  name: string;
  charId: CharacterId;
  weaponId: WeaponId;
  ready: boolean;
  connected: boolean;
}

export interface RoomSnapshot {
  code: string;
  status: 'LOBBY' | 'PLAYING';
  turn: 'P1' | 'P2';
  round: number;
  wind: number;
  mapId?: MapId;
  turnSeq: number;
  p1: RoomPlayerInfo;
  p2: RoomPlayerInfo | null;
}
