// Rain and snow: screen-space drops over the map on the shared clock, so an export shows the same weather every time.
// Pure positions here (tested); three/precip-layer.ts draws them on the GPU with the same formula.

export const PRECIP = {
  kind: 'none' as 'none' | 'rain' | 'snow',
  /** 'real': rain or snow only at the clock's hours when it fell (the place's Open-Meteo snapshot), as dense as
   *  it fell; the kind above stays where the snapshot has no such hour. */
  source: 'manual' as 'manual' | 'real',
  /** Real rain only: the streets darken and the lamps' pools spread for the hours after the rain (wet asphalt). */
  wetStreets: true,
  /** Drops on screen, x 1000. */
  density: 1.5,
  /** Falls per second through the frame for a near drop (rain); snow falls at a fifth of it. */
  speed: 1.4,
  /** Sideways drift, share of the fall (+ = to the right). */
  wind: 0.15,
  opacity: 0.45,
  /** Empty = a cold white for the rain, white for the snow. */
  color: '',
  /** Streak length px (rain) / flake size px (snow), for a near drop. */
  size: 18,
};
export type PrecipLook = typeof PRECIP;

/** Drop `i`'s fixed seed: x, y and depth in 0..1 (a hash, the same on every run). */
export function seedOf(i: number): [number, number, number] {
  const h = (k: number) => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };
  return [h(1), h(2), h(3)];
}

/** Where a drop is at `t` seconds, as a share of the frame (0..1, y down), the shader's formula. Near drops (depth 1)
 *  fall faster than far ones (0.4 x); snow sways. */
export function dropAt(seed: [number, number, number], t: number, look: Pick<PrecipLook, 'kind' | 'speed' | 'wind'>): [number, number] {
  const [sx, sy, z] = seed;
  const v = look.speed * (look.kind === 'snow' ? 0.2 : 1) * (0.4 + 0.6 * z);
  const fall = sy + t * v;
  const sway = look.kind === 'snow' ? 0.012 * Math.sin(t * 1.3 + sx * 40) : 0;
  const frac = (x: number) => x - Math.floor(x);
  return [frac(sx + fall * look.wind + sway), frac(fall)];
}

/** The precipitation of an hour of real weather: snow if more snow than rain fell, rain from 0.1 mm, none on a dry
 *  hour; denser with the amount (2 mm of rain or 0.5 cm of snow in the hour = the theme's density). Without weather (no
 *  snapshot, no clock) the theme's own kind stays. */
export function realPrecip(look: PrecipLook, w: { rainMm: number; snowCm: number } | null): PrecipLook {
  if (look.source !== 'real' || !w) return look;
  const snow = w.snowCm >= 0.05 && w.snowCm * 10 >= w.rainMm;
  const rain = !snow && w.rainMm >= 0.1;
  if (!snow && !rain) return { ...look, kind: 'none' };
  const k = snow ? w.snowCm / 0.5 : w.rainMm / 2;
  return { ...look, kind: snow ? 'snow' : 'rain', density: look.density * Math.min(2, Math.max(0.25, k)) };
}
