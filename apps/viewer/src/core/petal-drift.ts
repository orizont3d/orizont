// Petals that read on a light map. The first petals (core/leaves.ts, mode `fall`) were true to size: a 0.24 x 0.32 m
// sprite is a fifth of a pixel at zoom 15.4, in a pink 1.17:1 against the paper, so nothing reached the screen. Here
// a petal is a SYMBOL: never smaller than `minPx` pixels, in the flowers' data color with an ink edge, born only at
// the given source points (the flowering trees a person recorded), falling from the crown and carried along the
// wind. Pure and seeded: petal i of a source at story time t is always the same (N7).
//
// What is data and what is drawn: the source points and the wind's direction and speed are data (the hour's wind when
// the place has it, else the dominant sector of the season's measured series); the petals themselves, their number,
// size, fall and the distance they travel (`drift` times the wind) are drawn. Not a distance a smell travels.

export interface PetalDriftLook {
  /** Metres over the ground the petals leave the crown at. */
  height: number;
  /** Seconds a petal falls, and seconds it then lies on the ground before it starts again. */
  life: number;
  rest: number;
  /** Metres travelled per second of fall per m/s of wind (1 = as the air would carry it; more is a drawn choice). */
  drift: number;
  /** The sideways sway (m) and the crown's radius the petals start in (m). */
  sway: number;
  spread: number;
  /** Seconds into the step before the first petal leaves (the camera has landed). */
  after: number;
}

export const PETAL_DRIFT: PetalDriftLook = { height: 9, life: 3.2, rest: 2.4, drift: 3, sway: 1.2, spread: 2.6, after: 0 };

export interface PetalState { x: number; y: number; z: number; /** The turn in its own plane and the flutter out of it (radians). */ spin: number; flutter: number; /** 0..1: grows in at birth, shrinks out before it starts again. */ scale: number; onGround: boolean }

const hash = (seed: number, salt: number) => { const x = Math.sin(seed * 127.1 + salt * 311.7) * 43758.5453; return x - Math.floor(x); };
const smooth = (k: number) => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); };

/** Petal `i` of the source with `seed`, `t` seconds into the step: metres east / north / up from the source's foot.
 *  Each petal repeats its own cycle (the fall, the rest on the ground), offset by its seed, and every cycle starts
 *  somewhere else in the crown. A petal whose cycle began before `after` is not drawn yet (null): nothing hangs in
 *  the air when the step opens, the fall starts once the camera has landed. `wind` is m/s toward (east, north).
 *  `grounded` (reduced motion): every petal lies where it would land, at once. */
export function petalAt(i: number, seed: number, t: number, wind: readonly [number, number], look: PetalDriftLook, grounded = false): PetalState | null {
  const life = Math.max(0.2, look.life), period = life + Math.max(0, look.rest);
  const off = hash(seed, i * 7.3 + 1) * period;
  const n = grounded ? 0 : Math.floor((t - off) / period), born = off + n * period;
  if (!grounded && born < look.after) return null;
  const h = (k: number) => hash(seed + n * 13.7, i * 7.3 + k);
  const u = grounded ? life : t - born, falling = u < life, p = Math.min(1, u / life);
  // Where it leaves the crown (uniform over the disc), how far the wind takes it, the sway across the wind.
  const a0 = h(2) * 6.2832, r0 = look.spread * Math.sqrt(h(3));
  const carry = look.drift * life * p * (0.6 + 0.8 * h(4));
  const speed = Math.hypot(wind[0], wind[1]), ax = speed > 1e-6 ? -wind[1] / speed : 1, ay = speed > 1e-6 ? wind[0] / speed : 0;
  const s = look.sway * (0.5 + h(5)) * Math.sin(p * life * (1.2 + h(6)) + h(7) * 6.2832) * (falling ? 1 : 0.5);
  const fadeOut = falling || look.rest <= 0 ? 1 : 1 - smooth((u - life - look.rest * 0.7) / (look.rest * 0.3));
  return {
    x: r0 * Math.cos(a0) + wind[0] * carry + ax * s,
    y: r0 * Math.sin(a0) + wind[1] * carry + ay * s,
    z: falling ? Math.max(0.05, look.height * (1 - p)) : 0.05,
    spin: h(8) * 6.2832 + (falling ? u * (1.5 + 2 * h(9)) : life * (1.5 + 2 * h(9))),
    flutter: falling ? 0.7 * Math.sin(u * (2.4 + h(10)) + h(11) * 6.2832) : 0,
    scale: grounded ? 1 : smooth(p / 0.1) * fadeOut,
    onGround: !falling,
  };
}

/** A petal's side on the ground (m) so that it is at least `minPx` pixels at `mpp` metres per pixel. */
export const petalSide = (sizeM: number, minPx: number, mpp: number) => Math.max(sizeM, minPx > 0 ? minPx * mpp : 0);

export interface DriftWind { wind: [number, number]; basis: 'hour' | 'season' | 'none'; fromDeg: number | null; kmh: number | null }

/** The wind the petals take, m/s toward (east, north): the hour's own when the place has it, else the season's
 *  dominant sector at its mean speed, else none (they fall straight). Directions are degrees the wind blows FROM. */
export function driftWind(hour: { from: number; kmh: number } | null | undefined, season: { fromDeg: number; meanKmh: number } | null | undefined): DriftWind {
  const of = (from: number, kmh: number, basis: 'hour' | 'season'): DriftWind => { const to = ((from + 180) * Math.PI) / 180, v = kmh / 3.6; return { wind: [Math.sin(to) * v, Math.cos(to) * v], basis, fromDeg: from, kmh }; };
  if (hour && Number.isFinite(hour.from) && Number.isFinite(hour.kmh)) return of(hour.from, hour.kmh, 'hour');
  if (season && Number.isFinite(season.fromDeg) && Number.isFinite(season.meanKmh)) return of(season.fromDeg, season.meanKmh, 'season');
  return { wind: [0, 0], basis: 'none', fromDeg: null, kmh: null };
}

/** WCAG relative luminance of #rrggbb and the contrast of two colors (the petal against the paper). */
export function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0;
  const v = parseInt(m[1], 16), lin = (c: number) => { const x = c / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin((v >> 16) & 255) + 0.7152 * lin((v >> 8) & 255) + 0.0722 * lin(v & 255);
}
export const contrast = (a: string, b: string) => { const la = luminance(a), lb = luminance(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };

/** The edge a petal needs on a backdrop: the look's own, else the ink when the fill is under 3:1 against the backdrop
 *  (WCAG 1.4.11, graphics), else none. */
export const petalEdge = (fill: string, backdrop: string, ink: string, own = '') => own || (contrast(fill, backdrop) < 3 ? ink : '');

/** A petal drawn on a canvas: a rounded drop in one flat color with an optional ink edge. Square, transparent around. */
export function drawInkPetal(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, size: number, fill: string, edge: string, edgeShare = 0.09) {
  const s = size, w = edge ? Math.max(1, s * edgeShare) : 0, k = w / 2;
  ctx.clearRect(0, 0, s, s);
  ctx.beginPath();
  ctx.moveTo(s / 2, s * 0.1 + k);
  ctx.bezierCurveTo(s * 0.94 - k, s * 0.24, s * 0.84 - k, s * 0.86, s / 2, s * 0.92 - k);
  ctx.bezierCurveTo(s * 0.16 + k, s * 0.86, s * 0.06 + k, s * 0.24, s / 2, s * 0.1 + k);
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  if (edge) { ctx.lineJoin = 'round'; ctx.lineWidth = w; ctx.strokeStyle = edge; ctx.stroke(); }
}

/** The how-to-read line for the petals, by what moved them. */
export function petalNote(lang: 'en' | 'ro', w: Pick<DriftWind, 'basis'>): string {
  if (lang === 'ro') return w.basis === 'hour' ? 'Petalele sunt desenate: pornesc de la pomii notați de oameni și merg după vântul măsurat al orei; mărimea și distanța sunt alese, nu măsurate.'
    : w.basis === 'season' ? 'Petalele sunt desenate: pornesc de la pomii notați de oameni și merg după direcția dominantă a vântului măsurat în sezon (vântul orei nu e în date); mărimea și distanța sunt alese, nu măsurate.'
    : 'Petalele sunt desenate și cad drept: vântul acelor zile nu e în date.';
  return w.basis === 'hour' ? 'The petals are drawn: they start at the trees people recorded and follow the hour\'s measured wind; their size and the distance are chosen, not measured.'
    : w.basis === 'season' ? 'The petals are drawn: they start at the trees people recorded and follow the dominant direction of the season\'s measured wind (the hour\'s wind is not in the data); their size and the distance are chosen, not measured.'
    : 'The petals are drawn and fall straight: the wind of those days is not in the data.';
}
