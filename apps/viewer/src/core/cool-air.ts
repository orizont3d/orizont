// The number is data about neighbourhoods, not a forecast for these car parks; the rising air is illustrative. Pure.
import { clamp01, frac, rnd } from './park-fx-common';

export interface CoolAirLook { enabled: boolean; perPark: number; /** Rise (m) and loop (s). */ height: number; loop: number; size: number; color: string; /** The card with the measured gap. */ label: boolean; lift: number }
export const COOL_AIR: CoolAirLook = { enabled: false, perPark: 2, height: 90, loop: 9, size: 20, color: '#a9dcff', label: true, lift: 120 };

/** Particle k of a car park reached at stage `reached` (0 not yet, 1 long reached): height (m) and opacity at `t`. */
export function coolAt(seed: number, t: number, reached: number, look: Pick<CoolAirLook, 'height' | 'loop'>): { z: number; a: number; dx: number; dy: number } {
  const u = frac(rnd(seed, 1) + t / (look.loop * (0.8 + 0.4 * rnd(seed, 2))));
  return { z: 5 + u * look.height, a: clamp01(reached) * 0.4 * Math.min(1, u * 5) * (1 - u), dx: Math.sin(t * 0.3 + seed) * 12 * u, dy: Math.cos(t * 0.23 + seed * 1.7) * 12 * u };
}

/** The card's lines (empty without the numbers), with the manifest's values. */
export function coolCard(stats: { gap_c?: unknown; green_lst_c?: unknown; built_lst_c?: unknown }, lang: 'en' | 'ro'): string[] {
  const gap = Number(stats.gap_c);
  if (!Number.isFinite(gap) || !gap) return [];
  const n = gap.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-GB', { maximumFractionDigits: 1 });
  return lang === 'ro' ? [`-${n} °C`, 'cartierele verzi, vara (Landsat)'] : [`-${n} °C`, 'greener neighbourhoods, summer (Landsat)'];
}

export const coolAirNote = (lang: 'en' | 'ro', stats: { gap_c?: unknown; green_lst_c?: unknown; built_lst_c?: unknown }) => lang === 'ro'
  ? `Aerul rece care urcă e ilustrativ. Cifra e măsurată: vara (2024-2025), cele mai verzi cinci cartiere au avut suprafața la ${stats.green_lst_c} °C, cele mai construite cinci la ${stats.built_lst_c} °C (Landsat, domeniu public; ESA WorldCover 2021, CC BY 4.0); despre cartiere, nu o prognoză pentru parcări.`
  : `The rising cool air is illustrative. The number is measured: in summer (2024-2025) the five greenest neighbourhoods had a surface at ${stats.green_lst_c} °C, the five most built at ${stats.built_lst_c} °C (Landsat, public domain; ESA WorldCover 2021, CC BY 4.0); about neighbourhoods, not a forecast for the car parks.`;
