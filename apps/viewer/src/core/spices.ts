// The places on the plate as SPICES. Each mapped food place inside the plate's disc is one bead, its color the KIND of
// place (OpenStreetMap's tag, data/<place>/dish-places.geojson): restaurant = paprika, cafe = cinnamon, bakery =
// flour, fast food = mustard, every other kind (bar, pub, ice cream, marketplace, food court) = pepper. The colors
// live in core/taste-palette.ts (TASTE_SPICES). One bead per place, never two; a place beyond the plate is not drawn
// and is counted (`beyond`), so the note can say it. They fall in one after another, the order fixed by the file (no
// random), and come to rest ON the leaf under them, at the leaf's own height. What is honest: the color is the tag,
// not a taste; "other" is five tags under one name; the bead's size says nothing. Pure: no map, no clock, no random.
import { TASTE_CARD, TASTE_INK, TASTE_SPICES } from './taste-palette';

const clamp01 = (x: number) => Math.min(1, Math.max(0, Number.isFinite(x) ? x : 0));
const easeOutCubic = (x: number) => 1 - (1 - clamp01(x)) ** 3;

export type SpiceKind = keyof typeof TASTE_SPICES;
/** The order of the jars (the legend's rows, and the order the spices are sprinkled in). */
export const SPICE_KINDS: readonly SpiceKind[] = ['restaurant', 'cafe', 'bakery', 'fast_food', 'other'];
/** A place's jar from its `kind` tag: the four named kinds, everything else (and no tag) pepper. */
export const spiceKind = (kind: unknown): SpiceKind => (kind === 'restaurant' || kind === 'cafe' || kind === 'bakery' || kind === 'fast_food' ? kind : 'other');

/** The label of each jar: the kind of place (what the color means) and the spice it is drawn as. */
export const SPICE_WORDS: Record<SpiceKind, { en: string; ro: string; spice: { en: string; ro: string } }> = {
  restaurant: { en: 'Restaurants', ro: 'Restaurante', spice: { en: 'paprika', ro: 'boia' } },
  cafe: { en: 'Cafes', ro: 'Cafenele', spice: { en: 'cinnamon', ro: 'scorțișoară' } },
  bakery: { en: 'Bakeries', ro: 'Brutării', spice: { en: 'flour', ro: 'făină' } },
  fast_food: { en: 'Fast food', ro: 'Fast-food', spice: { en: 'mustard', ro: 'muștar' } },
  other: { en: 'Bars, pubs and others', ro: 'Baruri, pub-uri și altele', spice: { en: 'pepper', ro: 'piper' } },
};

/** A bead's edge: never black, a DARKER SHADE OF THE BEAD'S OWN COLOR (each channel at 58 %: dark paprika, dark
 *  cinnamon, a beige brown for flour, ochre for mustard); a fill that is already near black (pepper) takes a dark
 *  gray a little lighter than itself, so its edge still reads. */
export function spiceRing(hex: string): string {
  const c = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)), dark = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] < 48;
  return `#${c.map((v) => Math.round(dark ? v + 0.3 * (128 - v) : 0.58 * v).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}
/** The edges by kind, for the beads and for every swatch of the key (the overlay's pill and bars use these). */
export const SPICE_RINGS = Object.fromEntries(Object.entries(TASTE_SPICES).map(([k, v]) => [k, spiceRing(v)])) as Record<keyof typeof TASTE_SPICES, string>;

/** `fx.tasteRelief.spices`: the colored beads in the plate. */
export const SPICES = {
  enabled: false,
  /** The first bead leaves `at` s into the step; the whole fall takes `fall` s (0 = all lying from the first frame). */
  at: 1,
  fall: 3.2,
  /** How long one bead is in the air, as a share of the fall (the rest is the wait for its turn). */
  air: 0.3,
  /** 0 = the beads fall mixed; 1 = jar by jar (paprika, cinnamon, flour, mustard, pepper), as one sprinkles a dish. */
  byKind: 0.7,
  /** The bead's diameter on screen (px at 1080p), ring included; the height it falls from (m). */
  sizePx: 7,
  drop: 900,
  /** The fills by kind, the ring and the hairline around it (core/taste-palette.ts). */
  colors: { ...TASTE_SPICES } as Record<SpiceKind, string>,
  ring: TASTE_INK,
  halo: TASTE_CARD,
  /** The bead's edge by kind (spiceRing of its fill: always derived, never typed) and its width (px at 1080p: a hairline). */
  rings: { ...SPICE_RINGS } as Record<SpiceKind, string>,
  ringPx: 0.6,
  /** The places BEYOND the plate as beads on the table: each in its true direction from the plate's center, its
   *  distance scaled into the band `beyondRing` (plate radii) around the rim, the order of the distances kept. Same
   *  colors by kind. */
  beyond: false,
  beyondRing: [1.36, 1.56] as [number, number],
};
export type SpicesLook = typeof SPICES;
const HEX = /^#[0-9a-f]{6}$/i;
/** A step's spices (`fx.tasteRelief.spices`) over the defaults, every value inside its range. */
export function spicesLook(v: unknown): SpicesLook {
  const o = { ...SPICES, ...((v && typeof v === 'object' ? v : {}) as Partial<SpicesLook>) };
  const num = (x: unknown, lo: number, hi: number, d: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d);
  const hex = (x: unknown, d: string) => (typeof x === 'string' && HEX.test(x) ? x : d);
  const given = (o.colors && typeof o.colors === 'object' ? o.colors : {}) as Record<string, unknown>;
  const colors = Object.fromEntries(SPICE_KINDS.map((k) => [k, hex(given[k], TASTE_SPICES[k])])) as Record<SpiceKind, string>;
  return { enabled: o.enabled === true, at: num(o.at, 0, 60, 1), fall: num(o.fall, 0, 20, 3.2), air: num(o.air, 0.05, 1, 0.3), byKind: num(o.byKind, 0, 1, 0.7), sizePx: num(o.sizePx, 2, 30, 7), drop: num(o.drop, 0, 5000, 900), colors, ring: hex(o.ring, TASTE_INK), halo: hex(o.halo, TASTE_CARD), rings: Object.fromEntries(SPICE_KINDS.map((k) => [k, spiceRing(colors[k])])) as Record<SpiceKind, string>, ringPx: num(o.ringPx, 0.3, 3, 0.6),
    beyond: o.beyond === true, beyondRing: Array.isArray(o.beyondRing) && o.beyondRing.length === 2 ? [num(o.beyondRing[0], 1.05, 6, 1.36), Math.max(num(o.beyondRing[0], 1.05, 6, 1.36), num(o.beyondRing[1], 1.05, 6, 1.56))] : [...SPICES.beyondRing] as [number, number] };
}

export interface SpicePlace { id?: string; lng: number; lat: number; kind?: string | null; name?: string | null }
export interface SpiceBead {
  /** The place's index in the file and its id (one bead per place). */
  i: number;
  id: string;
  lng: number;
  lat: number;
  kind: SpiceKind;
  /** Its turn in the fall, 0..1. */
  turn: number;
}
export interface SpicePlan {
  beads: SpiceBead[];
  /** The places on the plate by jar, and those beyond the plate (not drawn; the note states them). */
  counts: Record<SpiceKind, number>;
  beyond: number;
  places: number;
}

const GOLDEN = 0.6180339887498949;
/** A bead's turn: its rank spread by the golden ratio (neighbors in the file never fall together), mixed with its jar's
 *  slot (`byKind`), so the spices arrive jar by jar and each jar as a scatter. The same at every run. */
export function spiceTurn(i: number, kind: SpiceKind, byKind = SPICES.byKind): number {
  const scatter = (i * GOLDEN) % 1, w = clamp01(byKind), jars = SPICE_KINDS.length;
  return (1 - w) * scatter + w * ((SPICE_KINDS.indexOf(kind) + scatter) / jars);
}

/** The beads of a plate: every place within `plateR` m of `center` (lng, lat), one bead each, in the file's order; a
 *  place met twice (the same id, or the same point and kind) is kept once. Distances on the local tangent plane. */
export function spicePlan(places: readonly SpicePlace[], center: [number, number], plateR: number, look: Pick<SpicesLook, 'byKind'> = SPICES): SpicePlan {
  const ky = 110574, kx = 111320 * Math.cos((center[1] * Math.PI) / 180), seen = new Set<string>();
  const counts = Object.fromEntries(SPICE_KINDS.map((k) => [k, 0])) as Record<SpiceKind, number>, beads: SpiceBead[] = [];
  let beyond = 0, n = 0;
  places.forEach((p, i) => {
    if (!p || !Number.isFinite(p.lng) || !Number.isFinite(p.lat)) return;
    const kind = spiceKind(p.kind), id = p.id ? String(p.id) : `${p.lng.toFixed(7)},${p.lat.toFixed(7)},${kind}`;
    if (seen.has(id)) return;
    seen.add(id); n += 1;
    if (Math.hypot((p.lng - center[0]) * kx, (p.lat - center[1]) * ky) > plateR) { beyond += 1; return; }
    counts[kind] += 1;
    beads.push({ i, id, lng: p.lng, lat: p.lat, kind, turn: spiceTurn(i, kind, look.byKind) });
  });
  return { beads, counts, beyond, places: n };
}

export interface TableBead { i: number; id: string; kind: SpiceKind; /** Its true distance from the plate's center (m) and bearing (radians clockwise from north). */ dist: number; bearing: number; /** Its place on the table, meters east and north of the plate's center. */ x: number; y: number }
/** The places beyond the plate, as beads on the table: every place farther than `plateR` m from `center` (the same
 *  rule, order and repeats as spicePlan, so plate + table = every place), in its true direction, its distance mapped
 *  linearly from [plateR, the farthest] into `ring` (plate radii). */
export function beyondBeads(places: readonly SpicePlace[], center: [number, number], plateR: number, ring: readonly [number, number] = SPICES.beyondRing): TableBead[] {
  const ky = 110574, kx = 111320 * Math.cos((center[1] * Math.PI) / 180), seen = new Set<string>(), out: TableBead[] = [];
  places.forEach((p, i) => {
    if (!p || !Number.isFinite(p.lng) || !Number.isFinite(p.lat)) return;
    const kind = spiceKind(p.kind), id = p.id ? String(p.id) : `${p.lng.toFixed(7)},${p.lat.toFixed(7)},${kind}`;
    if (seen.has(id)) return;
    seen.add(id);
    const e = (p.lng - center[0]) * kx, n = (p.lat - center[1]) * ky, dist = Math.hypot(e, n);
    if (dist > plateR) out.push({ i, id, kind, dist, bearing: Math.atan2(e, n), x: 0, y: 0 });
  });
  const far = out.reduce((hi, b) => Math.max(hi, b.dist), plateR);
  for (const b of out) { const r = plateR * (ring[0] + (ring[1] - ring[0]) * (far > plateR ? (b.dist - plateR) / (far - plateR) : 0)); b.x = r * Math.sin(b.bearing); b.y = r * Math.cos(b.bearing); }
  return out;
}

/** The fall `u` seconds into the step: 0 (none has left) .. 1 (all at rest). `still` (reduced motion): at rest at once. */
export const spicesState = (look: Pick<SpicesLook, 'enabled' | 'at' | 'fall'>, u: number, still = false) => (!look.enabled ? 0 : still || !(look.fall > 0) ? 1 : clamp01((u - look.at) / look.fall));
/** When the last bead is at rest, seconds into the step. */
export const spicesEnd = (look: Pick<SpicesLook, 'enabled' | 'at' | 'fall'>) => (look.enabled && look.fall > 0 ? look.at + look.fall : 0);
/** One bead between the air (0) and its leaf (1) at the fall's `k`: it waits its turn, then drops on an ease that
 *  lands (no bounce); every bead is down when k = 1. */
export function spiceK(k: number, turn: number, air = SPICES.air): number {
  const a = Math.min(1, Math.max(0.05, air));
  return easeOutCubic((clamp01(k) - (1 - a) * clamp01(turn)) / a);
}
/** A bead's height over its resting place (m) at its own k: from `drop` m, landing with no speed. */
export const spiceLift = (k: number, drop = SPICES.drop) => (1 - clamp01(k)) ** 2 * drop;

/** A bead's own flight, linear in time: 0 as it leaves its jar .. 1 at rest (it waits its `turn` first). */
export function spiceP(k: number, turn: number, air = SPICES.air): number {
  const a = Math.min(1, Math.max(0.05, air));
  return clamp01((clamp01(k) - (1 - a) * clamp01(turn)) / a);
}
/** The flight's beats, as shares of it: the fall, the first bounce, the second; then the bead lies. */
export const SPICE_BEATS = { fall: 0.5, one: 0.8, two: 0.94 } as const;
/** Where a bead is at `p` of its flight (spiceP), in meters around the plate's center: it drops under gravity from
 *  `drop` m onto a point a little off its place, bounces twice, lower each time (a sixth, then a twentieth of the
 *  drop), each bounce an arc that carries it toward its REAL coordinate, where it lies from the second landing on.
 *  The rim is a wall: the landing point is inside the plate (turned inward, or pulled back onto the edge of the
 *  floor), so the whole way, a straight line on the ground between two points of a disc, never leaves it. `z` is the
 *  height over the surface the bead rests on. Seeded by the bead's index: the same at every run, no clock, no random. */
export function spiceFlight(p: number, i: number, rest: readonly [number, number], plateR: number, drop = SPICES.drop): { x: number; y: number; z: number } {
  const t = clamp01(p), B = SPICE_BEATS;
  if (t >= B.two) return { x: rest[0], y: rest[1], z: 0 };
  // the landing point: 2 to 6 % of the plate's radius away, in the bead's own direction; inside the floor (95 % of the radius)
  const ang = 2 * Math.PI * ((i * 0.5698402909980532) % 1), far = plateR * (0.02 + 0.04 * ((i * 0.7548776662466927) % 1)), rin = 0.95 * plateR;
  let lx = rest[0] + far * Math.cos(ang), ly = rest[1] + far * Math.sin(ang);
  if (Math.hypot(lx, ly) > rin) { lx = rest[0] - far * Math.cos(ang); ly = rest[1] - far * Math.sin(ang); }
  const out = Math.hypot(lx, ly);
  if (out > rin) { const pull = Math.min(rin, Math.hypot(rest[0], rest[1])) / out; lx *= pull; ly *= pull; }
  if (t < B.fall) { const q = t / B.fall; return { x: lx, y: ly, z: drop * (1 - q * q) }; }
  // a bounce: a parabola in height, even speed on the ground; the first covers 65 % of the way home, the second the rest
  const first = t < B.one, q = first ? (t - B.fall) / (B.one - B.fall) : (t - B.one) / (B.two - B.one), from = first ? 0 : 0.65, to = first ? 0.65 : 1, w = from + (to - from) * q;
  return { x: lx + (rest[0] - lx) * w, y: ly + (rest[1] - ly) * w, z: drop * (first ? 1 / 6 : 1 / 20) * 4 * q * (1 - q) };
}

export interface SpiceLegendRow { kind: SpiceKind; label: string; spice: string; color: string; ring: string; halo: string; n: number }
/** The key as a spice jar's label: one row per jar that holds a place, the swatch drawn as the bead is (fill, ink
 *  ring, cream hairline), the kind of place as its name, the spice as its small print, the count on the plate. */
export function spiceLegend(plan: Pick<SpicePlan, 'counts'>, lang: 'en' | 'ro' = 'en', look: Pick<SpicesLook, 'colors' | 'ring' | 'halo'> & Partial<Pick<SpicesLook, 'rings'>> = SPICES): SpiceLegendRow[] {
  return SPICE_KINDS.filter((k) => plan.counts[k] > 0).map((k) => ({ kind: k, label: SPICE_WORDS[k][lang], spice: SPICE_WORDS[k].spice[lang], color: look.colors[k], ring: look.rings?.[k] ?? spiceRing(look.colors[k]), halo: look.halo, n: plan.counts[k] }));
}
