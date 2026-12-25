// The map (core/style-levels.json) names existing public themes only; the picker changes `state.theme`, the same
// switch as the "..." menu's Theme. Pure, no React.
import RAW from '../core/style-levels.json';
import type { Lang } from '../core/types';

export interface StyleVariant { id: string; name: Record<Lang, string>; theme: string; /** Still offered on a low GPU tier. */ light?: boolean }
export interface StyleLevel { id: string; on: boolean; /** Limited on a low GPU tier to its light variants. */ heavy?: boolean; name: Record<Lang, string>; hint: Record<Lang, string>; variants: StyleVariant[] }
export type Tier = 'low' | 'mid' | 'high' | null;

export const MAX_VARIANTS = 3;

export const STYLE_TEXT = {
  en: { button: 'Style', title: 'Map style', level: 'Level', variant: 'Variant', close: 'Close', gpu: 'Needs a stronger graphics card', gpuLight: 'Needs a stronger graphics card; Light works here' },
  ro: { button: 'Stil', title: 'Stilul hărții', level: 'Nivel', variant: 'Variantă', close: 'Închide', gpu: 'Are nevoie de o placă grafică mai puternică', gpuLight: 'Are nevoie de o placă grafică mai puternică; varianta Ușor merge aici' },
} as const;

/** The pause after an arrow key before the theme changes (a click changes it at once). */
export const KEY_REST_MS = 400;

/** The index an arrow key moves to among `on` items from `i` (wrapping, skipping the ones that are off), or null. */
export function radioMove(key: string, i: number, on: readonly boolean[]): number | null {
  const n = on.length;
  if (!n || !on.some(Boolean)) return null;
  const step = (from: number, d: 1 | -1) => { for (let k = 1; k <= n; k++) { const j = (from + d * k + n * n) % n; if (on[j]) return j; } return from; };
  if (key === 'ArrowDown' || key === 'ArrowRight') return step(i, 1);
  if (key === 'ArrowUp' || key === 'ArrowLeft') return step(i, -1);
  if (key === 'Home') return on.indexOf(true);
  if (key === 'End') return on.lastIndexOf(true);
  return null;
}

/** Every level of the file, `on` or not (for the tests). */
export const ALL_LEVELS: readonly StyleLevel[] = (RAW as { levels: StyleLevel[] }).levels;

/** The levels offered: `on`, their variants limited to the themes this build carries (at most three), none left empty. */
export function offeredLevels(levels: readonly StyleLevel[], themeIds: readonly string[]): StyleLevel[] {
  return levels.filter((l) => l.on).map((l) => ({ ...l, variants: l.variants.filter((v) => themeIds.includes(v.theme)).slice(0, MAX_VARIANTS) })).filter((l) => l.variants.length > 0);
}

/** The level and the variant a theme is, or null when the theme is not one of the picker's. */
export function styleOf(levels: readonly StyleLevel[], theme: string): { level: StyleLevel; variant: StyleVariant } | null {
  for (const level of levels) { const variant = level.variants.find((v) => v.theme === theme); if (variant) return { level, variant }; }
  return null;
}

/** On a low GPU tier a heavy level (Realistic) keeps only its light variants, and with none it is off as a whole. Any
 *  other tier (or none known), and every other level: everything is on. */
export const variantOn = (l: StyleLevel, v: StyleVariant, tier: Tier): boolean => tier !== 'low' || !l.heavy || !!v.light;
export const levelOn = (l: StyleLevel, tier: Tier): boolean => l.variants.some((v) => variantOn(l, v, tier));
/** A level whose variants are not all on (Realistic on a low tier): the picker says why. */
export const levelLimited = (l: StyleLevel, tier: Tier): boolean => l.variants.some((v) => !variantOn(l, v, tier));

/** The variant a level opens on: the same light as now (Night stays Night across the levels), else its first one that is on. */
export function variantFor(level: StyleLevel, currentVariant: string | null, tier: Tier): StyleVariant | null {
  const on = level.variants.filter((v) => variantOn(level, v, tier));
  return on.find((v) => v.id === currentVariant) ?? on[0] ?? null;
}

/** The GPU tier the map runs at (map/quality.ts publishes it as `__odGpu` once known), or null. */
export function tierNow(): Tier {
  const t = (globalThis as { __odGpu?: { tier?: string } }).__odGpu?.tier;
  return t === 'low' || t === 'mid' || t === 'high' ? t : null;
}
