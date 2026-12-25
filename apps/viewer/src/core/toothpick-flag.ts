// A toothpick flag planted in the heart of the cabbage (the density's peak, dish-places stats peak_lng / peak_lat). A
// thin wooden toothpick, a small paper flag in the plate's cream, the dish's two names on it in the ink: "Varză à la
// Cluj" and under it "Kolozsvári káposzta" (the Romanian and the Hungarian name of the same dish). Drawn, not data:
// only WHERE it stands is data. No state flag, no state color: paper, ink and wood. It grows out of the heart after
// the last leaf stands and the paper unrolls. It moves a little, "so it is not just a square": a breath of air over
// the plate (`breath` m at the free edge, `speed` waves a second: slow), on a paper that is never flat: a gentle fold
// (`wave`), the free edge curved (`curl`), a crease where it wraps the toothpick (`crease`), a thickness (`thick`).
// The breath is a closed form of the step's seconds (plus `t0`, the seconds the flag has already stood on the steps
// before, so the paper goes on where it was); reduced motion: the same curved paper, still. Pure: no map, no clock, no
// random.
import { TASTE_CARD, TASTE_INK, TASTE_TOOTHPICK, TASTE_TOOTHPICK_SHADE } from './taste-palette';

const clamp01 = (x: number) => Math.min(1, Math.max(0, Number.isFinite(x) ? x : 0));
const easeOutCubic = (x: number) => 1 - (1 - clamp01(x)) ** 3;
const smooth = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };

/** The dish's two names, in this order on the flag. Not translated: they ARE the two languages. */
export const FLAG_LINES = ['Varză à la Cluj', 'Kolozsvári káposzta'] as const;

/** `fx.tasteRelief.flag`: the toothpick flag. */
export const TOOTHPICK_FLAG = {
  enabled: false,
  /** It starts to rise `at` s into the step (-1 = `after` s after the last leaf stands), over `rise` s (0 = standing
   *  from the first frame); the paper unrolls over `unfurl` s, from halfway up. */
  at: -1,
  after: 0.3,
  rise: 1.1,
  unfurl: 0.9,
  /** Where it stands (lng, lat); null = the density's peak (the layer gives it). */
  lngLat: null as [number, number] | null,
  /** The toothpick: its length over the leaf and its radius (m). */
  stick: 2000,
  stickR: 26,
  /** The paper: its width and height (m), hung from just under the tip. */
  flag: [2400, 1060] as [number, number],
  /** The side the paper flies to (degrees clockwise from north of the viewer's own heading: the step's camera
   *  bearing puts the paper to the right of the stick, facing the viewer). */
  bearing: -15,
  /** The paper's fold: its size at the free edge (m), how many waves lie along the paper, their speed (waves per s;
   *  0 = a still paper, the default: there is no wind at the table). */
  wave: 26,
  waves: 0.8,
  speed: 0.4,
  /** The breath of air: how far (m) the free edge moves around its fold (0 = a still paper); the free edge's own curve
   *  (m, toward the viewer's back); the crease beside the toothpick (m); the paper's thickness (m, drawn as a second
   *  sheet behind the first); the seconds the flag has already stood before this step (the breath goes on from there). */
  breath: 105,
  curl: 44,
  crease: 9,
  thick: 9,
  t0: 0,
  lines: [...FLAG_LINES] as string[],
  font: "Fraunces, 'Iowan Old Style', Georgia, serif",
  weight: 600,
  paper: TASTE_CARD,
  ink: TASTE_INK,
  wood: TASTE_TOOTHPICK,
  woodShade: TASTE_TOOTHPICK_SHADE,
};
export type FlagLook = typeof TOOTHPICK_FLAG;
const HEX = /^#[0-9a-f]{6}$/i;
/** A step's flag (`fx.tasteRelief.flag`) over the defaults, every value inside its range; no text, no flag. */
export function flagLook(v: unknown): FlagLook {
  const o = { ...TOOTHPICK_FLAG, ...((v && typeof v === 'object' ? v : {}) as Partial<FlagLook>) };
  const num = (x: unknown, lo: number, hi: number, d: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d);
  const hex = (x: unknown, d: string) => (typeof x === 'string' && HEX.test(x) ? x : d);
  const lines = Array.isArray(o.lines) ? o.lines.filter((s) => typeof s === 'string' && s.trim()).map((s) => String(s).trim()).slice(0, 2) : [];
  const size = Array.isArray(o.flag) && o.flag.length === 2 ? o.flag : TOOTHPICK_FLAG.flag;
  const at = Array.isArray(o.lngLat) && o.lngLat.length === 2 && o.lngLat.every((n) => typeof n === 'number' && Number.isFinite(n)) ? [o.lngLat[0], o.lngLat[1]] as [number, number] : null;
  return {
    enabled: o.enabled === true && lines.length > 0, at: num(o.at, -1, 60, -1), after: num(o.after, 0, 20, 0.3), rise: num(o.rise, 0, 10, 1.1), unfurl: num(o.unfurl, 0, 10, 0.9), lngLat: at,
    stick: num(o.stick, 100, 6000, 2000), stickR: num(o.stickR, 2, 200, 26), flag: [num(size[0], 100, 6000, 2400), num(size[1], 50, 4000, 1060)], bearing: num(o.bearing, -360, 360, -15),
    wave: num(o.wave, 0, 400, 26), waves: num(o.waves, 0.2, 4, 0.8), speed: num(o.speed, 0, 2, 0.4),
    breath: num(o.breath, 0, 200, 105), curl: num(o.curl, 0, 300, 44), crease: num(o.crease, 0, 80, 9), thick: num(o.thick, 0, 60, 9), t0: num(o.t0, 0, 600, 0), lines: lines.length ? lines : [...FLAG_LINES],
    font: typeof o.font === 'string' && o.font ? o.font : TOOTHPICK_FLAG.font, weight: num(o.weight, 100, 900, 600), paper: hex(o.paper, TASTE_CARD), ink: hex(o.ink, TASTE_INK), wood: hex(o.wood, TASTE_TOOTHPICK), woodShade: hex(o.woodShade, TASTE_TOOTHPICK_SHADE),
  };
}

export interface FlagState {
  /** How far the toothpick stands out of the heart, 0..1. */
  up: number;
  /** How far the paper is unrolled, 0..1. */
  unfurl: number;
  /** The breath's own seconds: the step's seconds plus `t0`; 0 under reduced motion (the curved paper, still). */
  t: number;
}
type Timing = Pick<FlagLook, 'enabled' | 'at' | 'after' | 'rise' | 'unfurl'> & Partial<Pick<FlagLook, 't0'>>;
/** The second the flag starts to rise: its own `at`, or `after` s past `leavesEnd` (when the last leaf stands). */
export const flagStart = (look: Timing, leavesEnd = 0) => (look.at >= 0 ? look.at : Math.max(0, leavesEnd) + look.after);
/** The second it is fully out and unrolled (0 with no flag). */
export const flagEnd = (look: Timing, leavesEnd = 0) => (look.enabled ? flagStart(look, leavesEnd) + Math.max(look.rise, 0.5 * look.rise + look.unfurl) : 0);
/** The flag `u` seconds into its step. `still` (reduced motion): standing, unrolled, not waving. */
export function flagState(look: Timing, u: number, still = false, leavesEnd = 0): FlagState {
  if (!look.enabled) return { up: 0, unfurl: 0, t: 0 };
  if (still) return { up: 1, unfurl: 1, t: 0 };
  const t0 = flagStart(look, leavesEnd), v = u - t0;
  return { up: look.rise > 0 ? easeOutCubic(v / look.rise) : v >= 0 ? 1 : 0, unfurl: look.unfurl > 0 ? smooth((v - 0.5 * look.rise) / look.unfurl) : v >= 0.5 * look.rise ? 1 : 0, t: (look.t0 ?? 0) + Math.max(0, Number.isFinite(u) ? u : 0) };
}

type Cloth = Pick<FlagLook, 'wave' | 'waves' | 'speed'> & Partial<Pick<FlagLook, 'breath' | 'curl' | 'crease'>>;
/** The most the paper can stand off its own plane (m): the fold, the curve, the crease and the breath together. */
export const flagReach = (look: Cloth = TOOTHPICK_FLAG) => look.wave + (look.curl ?? 0) + (look.crease ?? 0) + (look.breath ?? 0);
/** The paper's offset from its own plane (m) at a point of the flag: `a` 0 at the toothpick .. 1 at the free edge,
 *  `b` 0 at the top .. 1 at the bottom, `t` s. Pinned along the toothpick (0 at a = 0). What never moves: a gentle fold
 *  (`wave`, two waves along the paper), the free edge's curve (`curl`, growing with the square of the way out, a
 *  little more at the bottom corner), the crease beside the toothpick. What moves: the breath, two slow travelling
 *  waves of `breath` m at the free edge, the second smaller and faster so it never repeats on a beat. Never more than
 *  flagReach. */
export function flagOffset(a: number, b: number, t: number, look: Cloth = TOOTHPICK_FLAG): number {
  const x = clamp01(a), y = clamp01(b), grip = x ** 1.3, w = 2 * Math.PI;
  const fold = look.wave * grip * (0.74 * Math.sin(w * look.waves * x) + 0.26 * Math.sin(w * 2.3 * look.waves * x + 1.1 * y));
  const curl = (look.curl ?? 0) * x * x * (0.8 + 0.2 * y), crease = -(look.crease ?? 0) * Math.exp(-(((x - 0.075) / 0.035) ** 2)) * Math.min(1, x / 0.03);
  const air = (look.breath ?? 0) * grip * (0.8 * Math.sin(w * (0.22 * x - look.speed * t)) + 0.2 * Math.sin(w * (0.8 * x - 1.7 * look.speed * t) + 0.9 * y));
  return fold + curl + crease + air;
}

/** The flag's two directions on the ground for a heading (degrees): along the paper (the viewer's right) and toward
 *  the viewer's back (the paper's normal), x east, y north. */
export function flagAxes(bearing: number): { along: [number, number]; normal: [number, number] } {
  const b = (bearing * Math.PI) / 180;
  return { along: [Math.cos(b), -Math.sin(b)], normal: [Math.sin(b), Math.cos(b)] };
}

/** The text's layout on the paper's canvas (px): the lettering area after the hem that wraps the toothpick, the two
 *  lines' sizes and baselines. The first name larger, the second under it; both shrink together to fit `fit` px. */
export function flagLayout(W: number, H: number, widths: (px: number, line: number) => number, lines: readonly string[]): { hem: number; x: number; size: number[]; y: number[] } {
  const hem = Math.round(0.055 * W), pad = Math.round(0.05 * W), room = W - hem - 2 * pad;
  let size = lines.length > 1 ? [0.3 * H, 0.215 * H] : [0.36 * H];
  const widest = Math.max(...size.map((s, i) => widths(s, i)));
  if (widest > room) size = size.map((s) => (s * room) / widest);
  const gap = 0.32 * (size[1] ?? 0), block = size[0] + (size[1] ? gap + size[1] : 0), top = (H - block) / 2;
  return { hem, x: hem + pad + room / 2, size, y: size.length > 1 ? [top + 0.5 * size[0], top + size[0] + gap + 0.5 * size[1]] : [H / 2] };
}
