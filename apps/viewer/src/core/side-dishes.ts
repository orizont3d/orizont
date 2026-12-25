
export interface SideDish {
  id: string;
  /** Under public/textures, a square 512 px crop of the credited Commons photo (CREDITS.md). */
  photo: string;
  ro: string;
  hu: string | null;
  /** German, the Transylvanian Saxon name where there is one. */
  de: string | null;
  /** The honest limit: what can be claimed (study 3.2), one line. */
  limit: string;
  license: string;
  /** Taken in Cluj-Napoca? (only the kürtőskalács and the Drejwen / Sciking photos are). */
  fromCluj: boolean;
}

export const SIDE_DISHES: readonly SideDish[] = [
  { id: 'sarmale', photo: 'day23/dishes/sarmale.jpg', ro: 'Sarmale', hu: 'Töltött káposzta', de: 'Krautwickel', limit: 'Already in the Kolozsvár cookbook of the 1690s; not exclusive to the city.', license: 'CC0', fromCluj: false },
  { id: 'papanasi', photo: 'day23/dishes/papanasi.jpg', ro: 'Papanași', hu: null, de: null, limit: 'On almost every Romanian menu; no claim that it is Cluj\'s own.', license: 'CC0', fromCluj: false },
  { id: 'goulash', photo: 'day23/dishes/goulash.jpg', ro: 'Gulaș ardelenesc', hu: 'Gulyásleves', de: 'Gulasch', limit: 'Listed on Romanian menus in Cluj-Napoca; its origin was not studied.', license: 'CC0', fromCluj: false },
  { id: 'kurtoskalacs', photo: 'day23/dishes/kurtoskalacs.jpg', ro: 'Kürtőskalács', hu: 'Kürtőskalács', de: 'Baumstriezel', limit: 'Street food of Hungarian influence, present in the city; no vendor verified.', license: 'CC BY 2.0', fromCluj: true },
  { id: 'langos', photo: 'day23/dishes/langos.jpg', ro: 'Langoș', hu: 'Lángos', de: 'Langosch', limit: 'Street food of Hungarian influence, present in the city; no vendor verified.', license: 'CC0', fromCluj: false },
  { id: 'mici', photo: 'day23/dishes/mici.jpg', ro: 'Mici', hu: null, de: 'Mititei', limit: 'A grill staple across Romania; the claim is not local.', license: 'CC0', fromCluj: true },
  { id: 'broscuta', photo: 'day23/dishes/broscuta.jpg', ro: 'Broscuța', hu: null, de: null, limit: 'A pastry seen in Cluj bakeries; its origin was not researched.', license: 'CC BY 4.0', fromCluj: true },
  { id: 'galuste', photo: 'day23/dishes/galuste.jpg', ro: 'Găluște cu prune', hu: 'Szilvásgombóc', de: 'Zwetschgenknödel', limit: 'A dessert common in Transylvania; the photo is from Cluj-Napoca, the claim is not local.', license: 'CC BY 4.0', fromCluj: true },
];

/** The legend line that goes with the dishes: they are photographs, not part of the map's data. */
export const SIDE_DISHES_NOTE = 'Photos';

/** Photos under CC BY-SA: the frames that show them are share-alike derivatives. */
export const SIDE_DISHES_SHARE_ALIKE: readonly string[] = SIDE_DISHES.filter((d) => d.license.includes('BY-SA')).map((d) => d.id);

export interface SideDishLook {
  /** The plate's radius, m (the layer's `plateR`). */
  plateR: number;
  /** Where the wall stands (degrees clockwise from north); the saucers take the other side. */
  wallBearing: number;
  /** The table's half size in plate radii (the saucers stay inside). */
  tableR: number;
  /** Radius of the ring of saucer centers, in plate radii. */
  ring: number;
  /** A saucer's radius, in plate radii. */
  saucerR: number;
  /** Half of the arc the saucers span, degrees, centered opposite the wall. */
  halfArc: number;
}

export const SIDE_DISHES_LOOK: SideDishLook = { plateR: 3900, wallBearing: -15, tableR: 2.2, ring: 1.58, saucerR: 0.19, halfArc: 78 };

export interface SaucerPlace {
  id: string;
  /** Center in meters from the plate's center, x east, y north. */
  x: number;
  y: number;
  /** In plate radii (same, not scaled). */
  rx: number;
  ry: number;
  /** Radius in meters. */
  r: number;
  /** The bearing the saucer sits at, degrees clockwise from north. */
  bearing: number;
}

/** The saucers' places: an arc on the side of the table away from the wall, the first dish at the wall's left going
 *  around, so the list's order is the order they appear. No saucer touches the plate's rim (1.17 plate radii) or another. */
export function saucerPlaces(n: number = SIDE_DISHES.length, look: SideDishLook = SIDE_DISHES_LOOK): SaucerPlace[] {
  const mid = look.wallBearing + 180, out: SaucerPlace[] = [];
  for (let i = 0; i < n; i++) {
    const f = n === 1 ? 0.5 : i / (n - 1);
    const bearing = mid - look.halfArc + 2 * look.halfArc * f, b = (bearing * Math.PI) / 180;
    const rx = look.ring * Math.sin(b), ry = look.ring * Math.cos(b);
    out.push({ id: SIDE_DISHES[i]?.id ?? `dish${i}`, x: rx * look.plateR, y: ry * look.plateR, rx, ry, r: look.saucerR * look.plateR, bearing });
  }
  return out;
}

export interface SideDishTiming {
  /** The clip time (s) of the first saucer. */
  from: number;
  /** Seconds between one saucer and the next. */
  stagger: number;
  /** Seconds a saucer takes to rise and fade in. */
  rise: number;
  /** The clip time (s) the saucers start to fade out together; null = they stay. */
  to: number | null;
  /** Seconds of that fade. */
  fade: number;
}

export const SIDE_DISHES_TIMING: SideDishTiming = { from: 0, stagger: 0.5, rise: 0.7, to: null, fade: 0.6 };

export interface SaucerState {
  /** 0..1: how far it has risen (eased). */
  k: number;
  /** Opacity, 0..1. */
  alpha: number;
  /** Lift above its resting height, in saucer radii (it settles down onto the table). */
  lift: number;
}

const ease = (x: number) => { const c = Math.min(1, Math.max(0, x)); return 1 - Math.pow(1 - c, 3); };

/** Saucer `i` at clip time `t` (s): a pure function, the same in Play and in the export. */
export function saucerState(t: number, i: number, tm: SideDishTiming = SIDE_DISHES_TIMING): SaucerState {
  const k = ease((t - tm.from - i * tm.stagger) / tm.rise);
  const out = tm.to === null ? 0 : ease((t - tm.to) / tm.fade);
  const alpha = Math.min(k * 1.6, 1) * (1 - out);
  return { k, alpha, lift: 0.9 * (1 - k) };
}

/** When the last saucer has settled (s). */
export function sideDishesDone(n: number = SIDE_DISHES.length, tm: SideDishTiming = SIDE_DISHES_TIMING): number {
  return tm.from + (n - 1) * tm.stagger + tm.rise;
}

/** `fx.sideDishes` from a story's JSON (clamped; unknown keys ignored). Null/false/absent = none. */
export function sideDishesFx(o: unknown): { timing: SideDishTiming; look: SideDishLook } | null {
  if (!o || typeof o !== 'object') return null;
  const v = o as Record<string, unknown>;
  const num = (x: unknown, lo: number, hi: number, d: number) => (typeof x === 'number' && isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d);
  const T = SIDE_DISHES_TIMING, L = SIDE_DISHES_LOOK;
  return {
    timing: { from: num(v.from, 0, 1e4, T.from), stagger: num(v.stagger, 0.05, 5, T.stagger), rise: num(v.rise, 0.1, 5, T.rise), to: v.to == null ? null : num(v.to, 0, 1e4, 0), fade: num(v.fade, 0.1, 5, T.fade) },
    look: { plateR: num(v.plateR, 500, 20000, L.plateR), wallBearing: num(v.wallBearing, -180, 360, L.wallBearing), tableR: num(v.tableR, 1.4, 6, L.tableR), ring: num(v.ring, 1.3, 3, L.ring), saucerR: num(v.saucerR, 0.08, 0.3, L.saucerR), halfArc: num(v.halfArc, 20, 120, L.halfArc) },
  };
}
