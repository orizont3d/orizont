// The wind of each season as glowing trails inside the snow globe's disc (fx.seasonWind,
// three/season-wind-layer.ts). The direction and speed are the real dominant daytime wind of the season (Open-Meteo
// archive, ERA5, data/<place>/wind-flow-<season>.json, core/wind-flow.ts dominantOf), or the day's wind for the
// "now" steps (the place manifest's weather-forecast now_wind_*); the colour is the season's. One layer for all
// steps: a step changes only its state (direction, speed, colour, opacity), blended over a few seconds of the clip
// clock. Every particle runs along a chord of the disc, parallel to the wind: it is born on the upwind rim and dies
// on the downwind rim, so nothing is ever drawn outside the disc. Positions are a pure function of the distance
// travelled, itself a pure function of the clip clock (no Math.random, no frame-to-frame accumulation).
import { WIND_FLOW, daytimeHours, dominantOf, type WindFlowFile } from './wind-flow';

export type WindSeason = 'spring' | 'summer' | 'autumn' | 'winter';

export interface SeasonWindLook {
  enabled: boolean;
  /** The season whose colour is drawn and, with source 'season', whose wind file is read. */
  season: WindSeason;
  /** 'season' = the dominant daytime wind of the season's file; 'now' = the manifest's wind of the day. */
  source: 'season' | 'now';
  /** 0 hides the trails (blended), 1 = full. */
  opacity: number;
  /** Particles at full quality (fewer on a lower quality level). */
  count: number;
  /** The band above the ground (m) the trails fly in, under the petals and flakes. */
  minHeight: number; maxHeight: number;
  /** Trail length (m) and ribbon width (m). */
  trail: number; width: number;
  /** Drawn speed: metres per second of clip per km/h of real wind (the clip is faster than the wind). */
  speedScale: number;
  /** Seconds a state change takes. */
  blend: number;
  /** The disc's radius is shrunk by this share so the trails keep clear of the glass. */
  inset: number;
  seed: number;
}

export const SEASON_WIND: SeasonWindLook = {
  enabled: false, season: 'winter', source: 'season', opacity: 0.6, count: 180, minHeight: 25, maxHeight: 40,
  trail: 45, width: 1.4, speedScale: 2.2, blend: 2.5, inset: 0.06, seed: 28,
};

/** Head and tail colour of a season's trail (the tail is where the glow fades). */
export const SEASON_WIND_COLORS: Record<WindSeason, { head: string; tail: string }> = {
  spring: { head: '#c9f7b4', tail: '#f6c3d8' }, // fresh green fading to pale pink
  summer: { head: '#ffe08a', tail: '#f5b041' }, // warm gold
  autumn: { head: '#ffb066', tail: '#c8602a' }, // copper / orange
  winter: { head: '#f2f8ff', tail: '#9cc6ff' }, // cold white-blue
};

/** The wind a step draws: degrees the wind blows TOWARD (clockwise from north) and km/h; null = no data. */
export interface WindNow { toDeg: number; kmh: number }

/** The dominant daytime wind of a season's file; null when none. */
export function seasonWindOf(file: WindFlowFile | null | undefined): WindNow | null {
  const d = dominantOf(daytimeHours(file, WIND_FLOW.dayFrom, WIND_FLOW.dayTo), WIND_FLOW.calmKmh);
  return d ? { toDeg: (d.fromDeg + 180) % 360, kmh: d.meanKmh } : null;
}

/** The day's wind from the manifest's weather-forecast stats; null when a value is missing. */
export function nowWindOf(stats: Record<string, unknown> | null | undefined): WindNow | null {
  // the models' median at the station's hour when the run has it (the same number as the forecast's 'now' column)
  // the models' median only: the single run's now_wind_* are legacy in the manifest (null over a stale number)
  const from = stats?.mm_now_wind_from_deg, kmh = stats?.mm_now_wind_kmh;
  return typeof from === 'number' && typeof kmh === 'number' && Number.isFinite(from) && Number.isFinite(kmh) ? { toDeg: (from + 180) % 360, kmh } : null;
}

const hex = (c: string): [number, number, number] => {
  const n = parseInt(c.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/** The state a step asks for, all in numbers (colours linear 0..1 per channel, as given). */
export interface WindState { toDeg: number; mps: number; head: [number, number, number]; tail: [number, number, number]; opacity: number }

export function stateOf(look: SeasonWindLook, wind: WindNow | null): WindState {
  const c = SEASON_WIND_COLORS[look.season] ?? SEASON_WIND_COLORS.winter;
  // No wind data: nothing drawn (null over wrong), the direction kept.
  return { toDeg: wind?.toDeg ?? 0, mps: wind ? wind.kmh * look.speedScale : 0, head: hex(c.head), tail: hex(c.tail), opacity: wind && look.enabled ? Math.max(0, Math.min(1, look.opacity)) : 0 };
}

/** A change of state on the clip clock: from `from` (the state drawn at `at`) to `to` over `blend` seconds, and the
 *  distance travelled at `at`. */
export interface WindChange { at: number; blend: number; from: WindState; to: WindState; dist0: number }

const smooth = (k: number) => k * k * (3 - 2 * k);
const share = (c: WindChange, t: number) => (c.blend <= 0 ? 1 : Math.max(0, Math.min(1, (t - c.at) / c.blend)));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** The shortest turn from a to b (degrees, -180..180]. */
export const turn = (a: number, b: number) => { const d = (((b - a) % 360) + 540) % 360 - 180; return d === -180 ? 180 : d; };

/** The state drawn at t: direction by the shortest turn, speed, colours and opacity eased. */
export function stateAt(c: WindChange, t: number): WindState {
  const k = smooth(share(c, t));
  const l3 = (a: [number, number, number], b: [number, number, number]) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)] as [number, number, number];
  return { toDeg: (((c.from.toDeg + turn(c.from.toDeg, c.to.toDeg) * k) % 360) + 360) % 360, mps: lerp(c.from.mps, c.to.mps, k), head: l3(c.from.head, c.to.head), tail: l3(c.from.tail, c.to.tail), opacity: lerp(c.from.opacity, c.to.opacity, k) };
}

/** Metres travelled at t: the integral of the eased speed since the change, added to the distance at the change.
 *  A pure function of t (the speed change never makes the particles jump). Before `at` the old speed runs backward. */
export function distanceAt(c: WindChange, t: number): number {
  const v0 = c.from.mps, dv = c.to.mps - c.from.mps, dt = t - c.at;
  if (dt <= 0 || c.blend <= 0) return c.dist0 + v0 * dt + (dt > 0 ? dv * dt : 0);
  // integral of smoothstep(x/b) from 0 to x: b * (u^3 - u^4 / 2), u = x / b
  const b = c.blend, x = Math.min(dt, b), u = x / b;
  const eased = b * (u * u * u - (u * u * u * u) / 2);
  return c.dist0 + v0 * dt + dv * (eased + Math.max(0, dt - b));
}

/** The next change when a step asks for `to` at t (the state then drawn becomes the start). */
export function changeTo(c: WindChange | null, to: WindState, t: number, blend: number): WindChange {
  if (!c) return { at: t, blend: 0, from: to, to, dist0: 0 };
  return { at: t, blend, from: stateAt(c, t), to, dist0: distanceAt(c, t) };
}

/** A hash in 0..1 (deterministic, the seed and the index). */
export function hash01(i: number, seed: number): number {
  let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(seed + 0x27d4eb2f, 0xc2b2ae35);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** One particle's fixed draw: the lateral offset of its chord (m, -R..R), its phase on the chord, its height and its
 *  speed factor. The offsets are spread evenly (stratified), not clumped. */
export interface WindParticle { offset: number; phase: number; height: number; speed: number }
export function particlesOf(n: number, radius: number, look: Pick<SeasonWindLook, 'minHeight' | 'maxHeight' | 'seed'>): WindParticle[] {
  const out: WindParticle[] = [];
  for (let i = 0; i < n; i++) {
    const u = (i + hash01(i, look.seed)) / n; // stratified in 0..1
    // sin spreads the chords as the disc's area does (more near the middle, where chords are long)
    const offset = radius * Math.sin((u * 2 - 1) * (Math.PI / 2)) * 0.98;
    out.push({ offset, phase: hash01(i, look.seed + 1), height: look.minHeight + (look.maxHeight - look.minHeight) * hash01(i, look.seed + 2), speed: 0.8 + 0.4 * hash01(i, look.seed + 3) });
  }
  return out;
}

/** Where a particle's head is along its chord (m from the chord's middle, -L..L) and its half length L; `alive` is
 *  false in the short gap between dying on the downwind rim and being born on the upwind one. Mirrors the shader. */
export function headOf(p: WindParticle, radius: number, dist: number): { s: number; half: number; alive: boolean } {
  const half = Math.sqrt(Math.max(0, radius * radius - p.offset * p.offset));
  const period = 2 * half + 0.25 * radius;
  const q = (((p.phase * period + dist * p.speed) % period) + period) % period;
  return { s: q - half, half, alive: q <= 2 * half };
}

/** A point of the trail in the disc's local metres (x east, y north): `back` metres behind the head, clamped at the
 *  upwind rim. */
export function trailPoint(p: WindParticle, radius: number, dist: number, toDeg: number, back: number): [number, number] {
  const { s, half } = headOf(p, radius, dist);
  const a = Math.max(-half, Math.min(half, s - back));
  const th = (toDeg * Math.PI) / 180, fx = Math.sin(th), fy = Math.cos(th), rx = Math.cos(th), ry = -Math.sin(th);
  return [fx * a + rx * p.offset, fy * a + ry * p.offset];
}

/** Fewer particles on a lower quality level (0 full .. 3 lowest); the AMD 610M runs at 1 or 2. */
export const countAt = (count: number, level: number) => Math.max(24, Math.round(count * [1, 0.7, 0.5, 0.3][Math.max(0, Math.min(3, level))]));
