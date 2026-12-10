import { createAstralSurface } from './astral.js';
import { createIceSurface } from './ice.js';
import { createLavaSurface } from './lava.js';
import { createWaterSurface } from './water.js';

export {
  createAstralSurface,
  createIceSurface,
  createLavaSurface,
  createWaterSurface,
};
export { createAuraTransferEffect, updateAuraTransferEffect } from './auraBeam.js';

/**
 * Factory creating the biome-matched animated 3D liquid / abyss shader surface.
 * @param {'magma' | 'glacier' | 'oasis' | 'storm' | 'emerald' | 'astral'} mode
 * @param {object} [opts]
 */
export function createBiomeSurface(mode, opts = {}) {
  switch (mode) {
    case 'magma':
      return createLavaSurface(opts);
    case 'glacier':
      return createIceSurface(opts);
    case 'oasis':
      return createWaterSurface({
        ...opts,
        deepColor: '#034e48',
        shallowColor: '#0ea5a4',
        foamColor: '#fef9c3',
        skyColor: '#93c5fd',
        waveHeight: 0.24,
        flowSpeed: 0.85,
      });
    case 'storm':
      return createWaterSurface({
        ...opts,
        deepColor: '#091124',
        shallowColor: '#1d4ed8',
        foamColor: '#bae6fd',
        skyColor: '#60a5fa',
        waveHeight: 0.42,
        flowSpeed: 1.35,
      });
    case 'emerald':
      return createWaterSurface({
        ...opts,
        deepColor: '#042f2e',
        shallowColor: '#10b981',
        foamColor: '#d1fae5',
        skyColor: '#fde68a',
        waveHeight: 0.26,
        flowSpeed: 0.9,
      });
    case 'astral':
    default:
      return createAstralSurface(opts);
  }
}
