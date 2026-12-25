// The sensors as fireflies (after the Fireflies Globe): from each air sensor a few points of light stream
// downwind in the real wind of the moment, wander a little, bob and pulse; more of them where the sensor read more
// PM2.5. A play on real data (where the sensors are, what they read, which way the wind blows), not the particles
// themselves. Pure: a firefly's place and glow at a time, from its seed, so the export draws the same frame twice.
export interface FirefliesLook {
  enabled: boolean; base: number; perPm: number; reach: number; lag: number; size: number; color: string;
  /** 'sensors' or 'green': a few warm points hovering slowly over green areas,
   *  illustrative (no firefly count is known): the polygons of `src` (a place's GeoJSON, e.g. the new parks) or, empty,
   *  the basemap's parks in view. */
  over?: 'sensors' | 'green';
  src?: string;
  /** Green: fireflies per hectare and at most this many in view. */
  perHa?: number;
  max?: number;
  /** Green: the hover band above the ground (m) and the slow wander's radius (m). */
  height?: number;
  drift?: number;
}
export const FIREFLIES: FirefliesLook = { enabled: false, base: 6, perPm: 1, reach: 60, lag: 0.6, size: 2.4, color: '', over: 'sensors', src: '', perHa: 30, max: 240, height: 2.5, drift: 2 };

/** How many fireflies a sensor sends: the base, plus one per µg/m³ of PM2.5 (none read: the base alone), at most 30. */
export const countFor = (pm25: number | null, look: Pick<FirefliesLook, 'base' | 'perPm'>) => Math.min(30, Math.round(look.base + look.perPm * Math.max(0, pm25 ?? 0)));

const frac = (x: number) => x - Math.floor(x);
/** A seed's own numbers in 0..1 (k picks which). */
export const rnd = (seed: number, k: number) => frac(Math.sin(seed * 127.1 + k * 311.7) * 43758.5453);

/** The firefly's offset from its sensor (metres, x east, y north, z up) and its glow 0..1 at `t` seconds: carried
 *  downwind at `lag` of the wind (m/s, x east, y north), looping over `reach` metres so the stream never ends;
 *  a sideways wander and a bob, each with the seed's own phase; a pulse of 1.2 to 2.4 s. In still air it hovers. */
export function fireflyAt(seed: number, t: number, wind: [number, number], look: Pick<FirefliesLook, 'reach' | 'lag'>): { x: number; y: number; z: number; glow: number } {
  const speed = Math.hypot(wind[0], wind[1]) * look.lag;
  const dir = speed > 1e-6 ? [wind[0] / Math.hypot(wind[0], wind[1]), wind[1] / Math.hypot(wind[0], wind[1])] : [0, 0];
  const along = speed > 1e-6 ? frac(rnd(seed, 1) + (t * speed) / look.reach) * look.reach : 0;
  const sway = (rnd(seed, 2) - 0.5) * 12 + Math.sin(t * (0.4 + rnd(seed, 3) * 0.5) + rnd(seed, 4) * 6.283) * 3;
  const z = 1.5 + rnd(seed, 5) * 3 + Math.sin(t * (0.7 + rnd(seed, 6) * 0.6) + rnd(seed, 7) * 6.283) * 0.6;
  const period = 1.2 + rnd(seed, 8) * 1.2;
  const glow = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin((t / period) * 6.283 + rnd(seed, 9) * 6.283), 3);
  // Fading in at the sensor and out at the end of the reach, so the loop does not pop.
  const edge = speed > 1e-6 ? Math.min(1, along / 6, (look.reach - along) / 10) : 1;
  return { x: dir[0] * along - dir[1] * sway, y: dir[1] * along + dir[0] * sway, z, glow: glow * Math.max(0, edge) };
}

// The generic fireflies over green areas (fx.fireflies.over "green"), illustrative. Pure, tested.

type XY = [number, number];
/** A ring's area in square metres (local metres, shoelace; either winding). */
export function ringArea(r: XY[]): number {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]);
  return Math.abs(a) / 2;
}
/** Is (x, y) inside the ring (even-odd)? */
export function inRing(x: number, y: number, r: XY[]): boolean {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Seeded places over polygons (local metres; first ring outer, the rest holes): `perHa` per hectare of the outer
 *  ring less its holes, all scaled down to at most `max`; each place tried inside its polygon's box up to 24 times.
 *  The same polygons give the same places (export-stable). */
export function greenPoints(polys: XY[][][], perHa: number, max: number): { x: number; y: number; seed: number }[] {
  const areas = polys.map((p) => Math.max(0, ringArea(p[0] ?? []) - p.slice(1).reduce((s, h) => s + ringArea(h), 0)));
  const want = areas.map((a) => (a / 1e4) * Math.max(0, perHa));
  const total = want.reduce((s, n) => s + n, 0);
  const k = total > max ? max / total : 1;
  const out: { x: number; y: number; seed: number }[] = [];
  polys.forEach((p, pi) => {
    const outer = p[0]; if (!outer || outer.length < 3) return;
    const n = Math.round(want[pi] * k);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of outer) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    for (let i = 0; i < n; i++) {
      const seed = pi * 1009 + i + 1;
      for (let t = 0; t < 24; t++) {
        const x = x0 + rnd(seed, 20 + t * 2) * (x1 - x0), y = y0 + rnd(seed, 21 + t * 2) * (y1 - y0);
        if (inRing(x, y, outer) && !p.slice(1).some((h) => inRing(x, y, h))) { out.push({ x, y, seed }); break; }
      }
    }
  });
  return out.slice(0, Math.max(0, max));
}

/** A green firefly's offset (metres) and glow at `t` s: a slow wander (two circles, 0.12-0.35 rad/s) of `drift`
 *  metres, hovering 0.4 m to 0.4 + `height` m over the ground with a gentle bob; the same pulse as the sensors' ones. */
export function fireflyHover(seed: number, t: number, look: Pick<FirefliesLook, 'height' | 'drift'>): { x: number; y: number; z: number; glow: number } {
  const d = look.drift ?? 2, w1 = 0.12 + rnd(seed, 11) * 0.23, w2 = 0.3 + rnd(seed, 12) * 0.3, p1 = rnd(seed, 13) * 6.283, p2 = rnd(seed, 14) * 6.283;
  const x = Math.sin(t * w1 + p1) * d + Math.sin(t * w2 + p2) * d * 0.35;
  const y = Math.cos(t * w1 + p1) * d + Math.cos(t * w2 * 1.3 + p2) * d * 0.35;
  const z = 0.4 + rnd(seed, 15) * (look.height ?? 2.5) + Math.sin(t * (0.5 + rnd(seed, 16) * 0.4) + p2) * 0.25;
  const period = 1.6 + rnd(seed, 8) * 1.8;
  const glow = 0.2 + 0.8 * Math.pow(0.5 + 0.5 * Math.sin((t / period) * 6.283 + rnd(seed, 9) * 6.283), 3);
  return { x, y, z, glow };
}
