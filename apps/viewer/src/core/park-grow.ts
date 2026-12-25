// The hero car park (the largest surface car park in the data, pipeline/utopia/hero.py) turning into a park on one
// camera, then every surface car park of the city, then their total as a square at true scale, then back to today's
// asphalt; on the clip's clock (Play and the export). Pure here; map/park-grow.ts draws it. Times are seconds into
// the step; a phase not set stays where the step puts it (`state`).
import type { Story } from './stories';

export interface ParkGrowLook {
  enabled: boolean;
  /** On a 'today' step, the utopia (the hero and the city green, no asphalt) held for these first seconds, then today at once; same camera, light and labels. */
  holdUtopia?: number;
  /** The hero's asphalt fading out, its green filling the footprint (seconds [from, to]). */
  sink?: [number, number]; grow?: [number, number];
  /** Every surface car park turning green, as a wave from the hero outwards (seconds [from, to]). */
  spread?: [number, number];
  /** The total as a square at true scale (seconds [from, to]), its label. */
  square?: [number, number]; squareLabel?: { en: string; ro: string };
  /** Where the step starts: 'today' (asphalt), 'hero' (the hero green), 'city' (every car park green). */
  state?: 'today' | 'hero' | 'city';
  /** A discreet landmark's label ("VIVO!" on the mall), [lng, lat]. */
  landmark?: { text: string; at: [number, number] };
  /** The asphalt's colour on this step (empty: the asphalt grey). */
  accent?: string;
  /** 17:50: the hero's footprint, a GeoJSON path (data/cluj-napoca/utopia-hero.geojson when empty). */
  src?: string;
  /** While the hero is green, the ways inside
   *  its footprint (aisles, driveways) are dropped from the street surface, the cars' lanes and the basemap's lines
   *  (core/inside-park.ts, map/park-grow.ts). */
  dropStreets?: boolean;
  cityColor?: string;
}
export const PARK_GROW: ParkGrowLook = { enabled: false };
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const span = (r: [number, number] | undefined, u: number, base: number) => (r ? smooth((u - r[0]) / Math.max(0.01, r[1] - r[0])) : base);

/** The step's own look carried to the map: the asphalt's accent, the hero's footprint, the dropped streets, the city's
 *  green; `noHero` when the step names no footprint and the place's manifest (read: its stats not empty) has no hero
 *  (utopia.hero_id): the map then draws no hero. A key only when set, so a step that sets none gives the map the same
 *  object as before. */
function extras(f: ParkGrowLook, stats: Record<string, unknown>) {
  return { ...(f.accent ? { accent: f.accent } : {}), ...(f.src ? { src: f.src } : {}), ...(f.dropStreets ? { dropStreets: true } : {}),
    ...(f.cityColor ? { cityColor: f.cityColor } : {}), ...(!f.src && Object.keys(stats).length && !stats.hero_id ? { noHero: true } : {}) };
}
/** The opacities `t` seconds into the clip: the hero's asphalt, its green, the city's car parks (0..1 and their wave
 *  front 0..1 from the hero outwards), the square; null on a step without `fx.parkGrow`. */
export function parkGrowAt(s: Pick<Story, 'steps'>, t: number, lang: 'en' | 'ro' = 'en', stats: Record<string, unknown> = {}): { asphalt: number; hero: number; city: number; square: number; label: string; side: number; landmark?: { text: string; at: [number, number] }; accent?: string; src?: string; dropStreets?: boolean; cityColor?: string; noHero?: boolean } | null {
  let start = 0;
  for (const st of s.steps) {
    if (t < start + st.duration || st === s.steps[s.steps.length - 1]) {
      const f = (st.fx as { parkGrow?: ParkGrowLook } | undefined)?.parkGrow;
      if (!f?.enabled) return null;
      const u = t - start, base = f.state ?? 'today';
      if (base === 'today' && f.holdUtopia && u < f.holdUtopia) return { asphalt: 0, hero: 1, city: 1, square: 0, label: '', side: Number(stats.parking_square_side_m) || 0, landmark: f.landmark, ...extras(f, stats) };
      const hero = Math.max(base === 'today' ? 0 : 1, span(f.grow, u, base === 'today' ? 0 : 1));
      const asphalt = base === 'today' ? 1 - span(f.sink, u, 0) : 0;
      const city = Math.max(base === 'city' ? 1 : 0, span(f.spread, u, base === 'city' ? 1 : 0));
      const label = (f.squareLabel?.[lang] ?? '').replace(/\{utopia\.([a-z_]+)\}/g, (_, k: string) => String(stats[k] ?? ''));
      return { asphalt, hero, city, square: span(f.square, u, 0), label, side: Number(stats.parking_square_side_m) || 0, landmark: f.landmark, ...extras(f, stats) };
    }
    start += st.duration;
  }
  return null;
}
/** The hero's footprint the map loads: the step's own, else the place's (data/<place>/utopia-hero.geojson, so
 *  Cluj-Napoca's path is the one it always was), none for a place without a hero (`noHero`). Pure. */
export function heroSrcOf(r: { src?: string; noHero?: boolean }, placeId: string): string | null {
  return r.src ?? (r.noHero ? null : `data/${placeId}/utopia-hero.geojson`);
}
/** The square's corners ([lng, lat]) of side `sideM` metres centred on [lng, lat]. Pure. */
export function squareAt(lng: number, lat: number, sideM: number): [number, number][] {
  const dLat = sideM / 2 / 110574, dLng = sideM / 2 / (111320 * Math.cos((lat * Math.PI) / 180));
  return [[lng - dLng, lat - dLat], [lng + dLng, lat - dLat], [lng + dLng, lat + dLat], [lng - dLng, lat + dLat], [lng - dLng, lat - dLat]];
}

let current: ReturnType<typeof parkGrowAt> = null;
let listener: ((r: ReturnType<typeof parkGrowAt>) => void) | null = null;
export function setParkGrow(r: ReturnType<typeof parkGrowAt>) { const q = r && { ...r, asphalt: Math.round(r.asphalt * 32) / 32, hero: Math.round(r.hero * 32) / 32, city: Math.round(r.city * 32) / 32, square: Math.round(r.square * 32) / 32 }; if (JSON.stringify(q) === JSON.stringify(current)) return; current = q; listener?.(q); }
/** The state now, for a second reader (the grass, three/grass-layer.ts) beside the one listener. */
export const parkGrowNow = () => current;
export function onParkGrow(fn: ((r: ReturnType<typeof parkGrowAt>) => void) | null) { listener = fn; if (fn) fn(current); }
