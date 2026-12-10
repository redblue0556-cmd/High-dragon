import { MapId } from './types';

export interface ArenaMapDef {
  id: MapId;
  name: string;
  subtitle: string;
  skyZenith: string;
  skyMid: string;
  skyEmber: string;
  skyHorizon: string;
  fogColor: string;
  fogDensity: number;
  hemiSky: string;
  hemiGround: string;
  sunColor: string;
  sunIntensity: number;
  chasmGlowColor: string;
  cliffTint: string;
  cragTint: string;
  bridgeWoodTint: string;
  steelTint: string;
  mountainPeak: string;
  mountainSlope: string;
  mountainEmber: string;
  beaconStyle: 'fire' | 'ice' | 'sun';
  beaconColor: string;
  beaconCore: string;
  emberColor: string;
  abyssLabel: string;
  pillarAccent: string;
  coreColor: string;
  gravityScale: number;
  windBias: number;
  riverMode: 'magma' | 'glacier' | 'oasis';
}

export const ARENA_MAPS: Record<MapId, ArenaMapDef> = {
  volcanic_maw: {
    id: 'volcanic_maw',
    name: "Gunung Berapi · Dragon's Maw",
    subtitle: 'Molten Caldera · Magma Winds',
    skyZenith: '#070a14',
    skyMid: '#181326',
    skyEmber: '#5a1f10',
    skyHorizon: '#9a3412',
    fogColor: '#150e18',
    fogDensity: 0.0076,
    hemiSky: '#93c5fd',
    hemiGround: '#451a03',
    sunColor: '#fff1d6',
    sunIntensity: 2.3,
    chasmGlowColor: '#f97316',
    cliffTint: '#cbd5e1',
    cragTint: '#4b5563',
    bridgeWoodTint: '#ffffff',
    steelTint: '#1e293b',
    mountainPeak: '#161b28',
    mountainSlope: '#231820',
    mountainEmber: '#6e2310',
    beaconStyle: 'fire',
    beaconColor: '#f97316',
    beaconCore: '#fef08a',
    emberColor: '#fb923c',
    abyssLabel: 'LAVA SPLASH',
    pillarAccent: '#f59e0b',
    coreColor: '#f97316',
    gravityScale: 1.0,
    windBias: 1.0,
    riverMode: 'magma',
  },
  glacial_spire: {
    id: 'glacial_spire',
    name: 'Gunung Es · Glacial Spire',
    subtitle: 'Frozen Aurora Gorge · Cryo Gale',
    skyZenith: '#040c1e',
    skyMid: '#0f2942',
    skyEmber: '#155e75',
    skyHorizon: '#38bdf8',
    fogColor: '#0c1c30',
    fogDensity: 0.0072,
    hemiSky: '#bae6fd',
    hemiGround: '#0c4a6e',
    sunColor: '#e0f2fe',
    sunIntensity: 2.4,
    chasmGlowColor: '#22d3ee',
    cliffTint: '#e0f2fe',
    cragTint: '#7dd3fc',
    bridgeWoodTint: '#cbd5e1',
    steelTint: '#334155',
    mountainPeak: '#f0f9ff',
    mountainSlope: '#334155',
    mountainEmber: '#0284c7',
    beaconStyle: 'ice',
    beaconColor: '#38bdf8',
    beaconCore: '#f0f9ff',
    emberColor: '#bae6fd',
    abyssLabel: 'CRYO SHATTER',
    pillarAccent: '#22d3ee',
    coreColor: '#38bdf8',
    gravityScale: 1.0,
    windBias: 1.2,
    riverMode: 'glacier',
  },
  desert_oasis: {
    id: 'desert_oasis',
    name: 'Gurun Pasir · Sunlit Oasis',
    subtitle: 'Golden Canyon & Palm Oasis · Desert Breeze',
    skyZenith: '#0c2d48',
    skyMid: '#1e6091',
    skyEmber: '#d97706',
    skyHorizon: '#fcd34d',
    fogColor: '#78350f',
    fogDensity: 0.0062,
    hemiSky: '#fef3c7',
    hemiGround: '#92400e',
    sunColor: '#fffbeb',
    sunIntensity: 2.55,
    chasmGlowColor: '#0ea5e9',
    cliffTint: '#f59e0b',
    cragTint: '#b45309',
    bridgeWoodTint: '#d6b88d',
    steelTint: '#78350f',
    mountainPeak: '#d97706',
    mountainSlope: '#92400e',
    mountainEmber: '#fbbf24',
    beaconStyle: 'sun',
    beaconColor: '#fbbf24',
    beaconCore: '#fef9c3',
    emberColor: '#fde68a',
    abyssLabel: 'OASIS SPLASH',
    pillarAccent: '#fbbf24',
    coreColor: '#10b981',
    gravityScale: 1.0,
    windBias: 0.9,
    riverMode: 'oasis',
  },
};

export const MAP_IDS: MapId[] = ['volcanic_maw', 'glacial_spire', 'desert_oasis'];

let lastRolledMapId: MapId | null = null;

/**
 * Randomly rotates across the 3 distinct battle arenas on each Battle click,
 * guaranteeing a fresh biome without repeating the immediately preceding arena.
 */
export function pickRandomMapId(): MapId {
  const pool = lastRolledMapId
    ? MAP_IDS.filter((id) => id !== lastRolledMapId)
    : MAP_IDS;
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  lastRolledMapId = chosen;
  return chosen;
}
