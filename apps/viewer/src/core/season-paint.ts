import { mixHex } from './silhouette';

export const SEASONS = ['winter', 'spring', 'summer', 'autumn'] as const;
export type Season = (typeof SEASONS)[number];

/** The tokens of one season: the ground, the grass and parks, the woods, the lake and the river (the water polygons
 *  by class, the waterway lines), the paths and alleys, the minor and major streets with their casing, the flat
 *  building footprints and the 3D buildings. */
export interface SeasonPalette {
  ground: string; grass: string; wood: string; lake: string; river: string;
  path: string; minor: string; major: string; casing: string; building: string; extrusion: string;
}
export type SeasonPalettes = Partial<Record<Season, Partial<SeasonPalette>>>;
export const TOKENS: (keyof SeasonPalette)[] = ['ground', 'grass', 'wood', 'lake', 'river', 'path', 'minor', 'major', 'casing', 'building', 'extrusion'];

/** Where the clip stands between two seasons: `u` the raw share of the blend (0..1, linear); eased in seasonPaint. */
export interface SeasonState { from: Season; to: Season; u: number }

/** The seconds a step takes to turn from the season before into its own, when it does not say. */
export const SEASON_BLEND = 2.5;

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const seasonOf = (st: { fx?: unknown }): Season | null => {
  const s = (st.fx as { weatherDance?: { season?: unknown } } | undefined)?.weatherDance?.season;
  return typeof s === 'string' && (SEASONS as readonly string[]).includes(s) ? (s as Season) : null;
};

/** The season at `t` seconds into the clip: null on a step that names none (the theme's own colors). The step turns
 *  from the last season named before it (its own when none was) over its first `blend` seconds (at most 80 % of its length, so every step settles on its own season: Story = Play). */
export function seasonAt(s: { steps: { duration: number; fx?: unknown }[] }, t: number): SeasonState | null {
  let start = 0, before: Season | null = null;
  for (let i = 0; i < s.steps.length; i++) {
    const st = s.steps[i], own = seasonOf(st);
    if (t < start + st.duration || i === s.steps.length - 1) {
      if (!own) return null;
      const from = before ?? own;
      if (from === own) return { from, to: own, u: 1 };
      const raw = (st.fx as { weatherDance?: { blend?: unknown } }).weatherDance?.blend;
      const blend = Math.min(0.8 * st.duration, typeof raw === 'number' && raw >= 0 ? raw : SEASON_BLEND);
      return { from, to: own, u: blend <= 0 ? 1 : Math.min(1, Math.max(0, (t - start) / blend)) };
    }
    if (own) before = own;
    start += st.duration;
  }
  return null;
}

/** The base colors between season `from` and season `to` at raw progress `t` (0..1, eased with smoothstep). A token the
 *  theme leaves out of a palette takes the other season's (so it never jumps); out of both, it is left out. */
export function seasonPaint(palettes: SeasonPalettes, from: Season, to: Season, t: number): Partial<SeasonPalette> {
  const a = palettes[from] ?? {}, b = palettes[to] ?? {}, k = smooth(t), out: Partial<SeasonPalette> = {};
  for (const key of TOKENS) {
    const x = a[key] ?? b[key], y = b[key] ?? a[key];
    if (x && y) out[key] = k <= 0 ? x.toLowerCase() : k >= 1 ? y.toLowerCase() : mixHex(x, y, k);
  }
  return out;
}

// The clip's state handed to the map (ui/ClipPreview.tsx through core/clip-fx.ts, ui/VideoExport.tsx); one listener.
let current: SeasonState | null = null;
let listener: ((s: SeasonState | null) => void) | null = null;
const same = (a: SeasonState | null, b: SeasonState | null) => a === b || (!!a && !!b && a.from === b.from && a.to === b.to && a.u === b.u);
export function setSeasonPaint(s: SeasonState | null) { if (same(s, current)) return; current = s; listener?.(s); }
export function onSeasonPaint(fn: ((s: SeasonState | null) => void) | null) { listener = fn; if (fn) fn(current); }
