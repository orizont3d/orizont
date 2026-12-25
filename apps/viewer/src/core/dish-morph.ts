// The map of where the city eats becomes a dish seen from above, and back. Every food place mapped in OpenStreetMap is
// one particle; it travels from its place on the map to a place on a plate, where the particles of one group (a tag
// value: the kind of place, or its `cuisine` tag) lie together as one ingredient, then it travels back. The layouts,
// the grouping and the drawing here are our own and generic (no particular dish is depicted).
//
// What is honest and what is drawn:
//  - the particles are COUNTS of mapped places: one place, one particle, at both ends (dishParticles keeps the count);
//  - the area of an ingredient on the plate is proportional to its count (not to taste, quality or sales);
//  - the position ON the plate is a drawing: it says nothing about where a place is;
//  - how complete OpenStreetMap is for food places is unknown, and the legend says so;
//  - a group below `minGroup` places, and all but the `maxNamed` largest, are "other"; a place without the tag is
//    "untagged"; both are shown with their shares, and the thresholds are printed in the legend.
// Pure: no map, no clock, no random. The same grouping is computed by the pipeline for the manifest keys
// (pipeline/sources/dish_places.py); one fixture checks both (pipeline/tests/fixtures/dish_groups.json).
import type { ListViewSpec, Row } from './module';
import type { Lang } from './types';
import { UNIT_DARK, UNIT_LIGHT } from './unit-colour';

export type Pt = [number, number];
export { DISH_FLAG, DISH_MORPH, dishFlagOn, dishFlagged, type DishGroupKey, type DishLayoutId, type DishMorphLook, type DishPalette } from './dish-morph-flag';
import { DISH_MORPH, type DishGroupKey, type DishLayoutId, type DishMorphLook, type DishPalette } from './dish-morph-flag';
import { TASTE_HEIGHT_SWATCH, TASTE_INK, TASTE_RAMP } from './taste-palette';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
const clamp01 = (v: number) => clamp(v, 0, 1);
const smooth = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
const easeInOut = (x: number) => { const t = clamp01(x); return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; };

/** The look of a step or a theme (`fx.dishMorph`) over the defaults, with every value inside its range. */
export function dishMorphLook(fx: unknown): DishMorphLook {
  const o = { ...DISH_MORPH, ...(((fx as { dishMorph?: Partial<DishMorphLook> } | null | undefined)?.dishMorph) ?? {}) };
  return {
    ...o, enabled: o.enabled === true, layout: o.layout === 'layered' ? 'layered' : o.layout === 'tray' ? 'tray' : 'bowl', groupKey: o.groupKey === 'cuisine' ? 'cuisine' : 'kind',
    minGroup: Math.max(1, Math.round(clamp(o.minGroup, 1, 1e6))), maxNamed: Math.round(clamp(o.maxNamed, 0, PALETTE_SLOTS.length)), auto: o.auto !== false, progress: clamp01(o.progress),
    startAt: clamp(o.startAt, 0, 600), travel: clamp(o.travel, 0.2, 60), hold: clamp(o.hold, 0, 60), back: clamp(o.back, 0.2, 60), stagger: clamp(o.stagger, 0, 0.9),
    radius: clamp(o.radius, 0.05, 0.5), cx: clamp01(o.cx), cy: clamp01(o.cy), mapDot: clamp(o.mapDot, 0.5, 20), dividers: o.dividers === true, plateFill: clamp01(o.plateFill), palette: o.palette === 'taste' ? 'taste' : 'unit',
    whole: o.whole === true, slideTo: typeof o.slideTo === 'number' && o.slideTo >= 0 ? clamp01(o.slideTo) : -1, slideS: clamp(o.slideS, 0, 10), labels: o.labels === true, labelsAlpha: clamp01(o.labelsAlpha ?? 1),
  };
}

// ---------------------------------------------------------------------------------------------------------- groups

export const OTHER = 'other', UNTAGGED = 'untagged';
export interface DishGroup { id: string; n: number; /** How many tag values the row holds (1 for a named group, 0 for untagged). */ kinds: number; /** Share of the places, %, one decimal. */ pct: number }

/** Percentages at one decimal that add up to exactly 100.0 (largest remainder); all 0 when there is nothing. */
export function sharesTo100(counts: number[]): number[] {
  const total = counts.reduce((a, c) => a + c, 0);
  if (total <= 0) return counts.map(() => 0);
  const exact = counts.map((c) => (c * 1000) / total), floor = exact.map((e) => Math.floor(e));
  const left = 1000 - floor.reduce((a, f) => a + f, 0);
  const order = counts.map((_, i) => i).sort((a, b) => (exact[b] - floor[b]) - (exact[a] - floor[a]) || counts[b] - counts[a] || a - b);
  for (const i of order.slice(0, left)) floor[i] += 1;
  return floor.map((f) => f / 10);
}

/** The groups of a tag's values (null = no tag): the `maxNamed` largest with at least `minGroup` places, by count (ties
 *  by name), then "other" (the rest together, with how many values it holds), then "untagged"; empty rows left out. */
export function dishGroups(values: (string | null | undefined)[], minGroup = DISH_MORPH.minGroup, maxNamed = DISH_MORPH.maxNamed): DishGroup[] {
  const counts = new Map<string, number>();
  let untagged = 0;
  for (const v of values) { if (v === null || v === undefined || v === '') untagged += 1; else counts.set(v, (counts.get(v) ?? 0) + 1); }
  const reserved = (k: string) => k === OTHER || k === UNTAGGED;
  const big = [...counts].filter(([k, n]) => n >= minGroup && !reserved(k)).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const small = [...counts].filter(([k, n]) => n < minGroup || reserved(k));
  while (big.length > Math.max(0, maxNamed)) small.push(big.pop()!);
  const rows: Omit<DishGroup, 'pct'>[] = big.map(([id, n]) => ({ id, n, kinds: 1 }));
  if (small.length) rows.push({ id: OTHER, n: small.reduce((a, [, n]) => a + n, 0), kinds: small.length });
  if (untagged) rows.push({ id: UNTAGGED, n: untagged, kinds: 0 });
  const pct = sharesTo100(rows.map((r) => r.n));
  return rows.map((r, i) => ({ ...r, pct: pct[i] }));
}

/** The index of the row a tag value falls in (a value that is not a named row is "other"; no value is "untagged"). */
export function groupIndex(value: string | null | undefined, groups: DishGroup[]): number {
  if (value === null || value === undefined || value === '') return groups.findIndex((g) => g.id === UNTAGGED);
  const named = groups.findIndex((g) => g.id === value && g.id !== OTHER && g.id !== UNTAGGED);
  return named >= 0 ? named : groups.findIndex((g) => g.id === OTHER);
}

// --------------------------------------------------------------------------------------------------------- layouts

/** The plate, in its own units: the food lies in the disc of radius 1; the rim is drawn at RIM_IN and RIM_OUT. */
export const RIM_IN = 1.09, RIM_OUT = 1.22;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** `n` points spread evenly over the unit disc (a sunflower spiral): point i at radius sqrt((i + 0.5) / n). Each point
 *  stands for the same area, pi / n, so a run of points is an area proportional to its length. */
export function sunflower(n: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) { const r = Math.sqrt((i + 0.5) / n), a = i * GOLDEN; out.push([r * Math.cos(a), r * Math.sin(a)]); }
  return out;
}
/** A particle's radius on the plate for `n` particles, plate units: 0.62 of half the mean spacing, so neighbors do not
 *  touch, and never so large (a handful of places) that a particle at the edge crosses the rim. */
export const dishDot = (n: number) => (n > 0 ? Math.min(0.06, 0.31 * Math.sqrt(Math.PI / n)) : 0);

const circle = (r: number, n = 96): Pt[] => Array.from({ length: n + 1 }, (_, i) => { const a = (2 * Math.PI * i) / n; return [r * Math.cos(a), r * Math.sin(a)] as Pt; });
/** The share of the unit disc's area below the height y (-1..1). */
export const discBelow = (y: number) => { const t = clamp(y, -1, 1); return 0.5 + (t * Math.sqrt(1 - t * t) + Math.asin(t)) / Math.PI; };
/** The height below which the share `f` (0..1) of the unit disc's area lies (bisection). */
export function heightOfShare(f: number): number {
  let lo = -1, hi = 1;
  for (let i = 0; i < 48; i++) { const mid = (lo + hi) / 2; if (discBelow(mid) < f) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

export interface DishRegion { /** Share of the food disc's area, 0..1 (= the group's share of the count). */ share: number; contains: (x: number, y: number) => boolean }
export interface DishLaid {
  /** One list of places on the plate per group, as many as the group's weight. */
  slots: Pt[][];
  /** The plate's ink outline (closed lines). */
  outline: Pt[][];
  /** The lines between the ingredients. */
  dividers: Pt[][];
  regions: DishRegion[];
  /** The order in which a group's slots are given to its places (see `along`). */
  slotOrder: (p: Pt) => number;
  /** A particle's radius on this dish, plate units (absent: dishDot of the count, the disc's). */
  dot?: number;
  /** Drawn ornament on the dish (ink and cream, never data): the tray's sour-cream zigzag. */
  garnish?: Pt[][];
  /** Where a group's direct label stands (plate units), one per group. */
  labelAt?: Pt[];
  /** What a place is sorted by before it takes a slot: its direction from the center of the places (`angle`), or how
   *  far east it is (`east`); so neighbors on the map tend to stay neighbors on the plate. */
  along: 'angle' | 'east';
}
/** A dish: given the groups' weights (whole counts), where each particle lies and what the plate looks like. */
export interface DishLayout { id: DishLayoutId; lay: (weights: number[]) => DishLaid }

const cumulative = (weights: number[]) => { const total = weights.reduce((a, w) => a + w, 0) || 1; let run = 0; return weights.map((w) => { const from = run / total; run += w; return [from, run / total] as Pt; }); };
const PLATE_OUTLINE = (): Pt[][] => [circle(RIM_OUT), circle(RIM_IN)];
const angleOf = (p: Pt) => Math.atan2(p[1], p[0]);

/** Concentric rings: the first group is the disc in the middle, each next one a ring around it. Ring k holds exactly
 *  its count of the spiral's points, between the radii sqrt(share before) and sqrt(share with it). */
export const bowl: DishLayout = {
  id: 'bowl',
  lay(weights) {
    const n = weights.reduce((a, w) => a + w, 0), pts = sunflower(n), cum = cumulative(weights);
    let at = 0;
    const slots = weights.map((w) => { const run = pts.slice(at, at + w); at += w; return run; });
    return {
      slots, outline: PLATE_OUTLINE(), dividers: cum.slice(0, -1).map(([, to]) => circle(Math.sqrt(to))), along: 'angle', slotOrder: angleOf,
      regions: cum.map(([from, to], i) => ({ share: to - from, contains: (x: number, y: number) => { const f = x * x + y * y; return f >= from && (f < to || (i === cum.length - 1 && f <= 1 + 1e-9)); } })),
    };
  },
};

/** Stacked bands inside the round dish: the first group is the top band, each next one below it. The bands are cut at
 *  the heights that give each its share of the disc's area; a band takes the spiral's points from the top down. */
export const layered: DishLayout = {
  id: 'layered',
  lay(weights) {
    const n = weights.reduce((a, w) => a + w, 0), cum = cumulative(weights);
    const pts = sunflower(n).sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    let at = 0;
    const slots = weights.map((w) => { const run = pts.slice(at, at + w); at += w; return run; });
    // Band k lies between the heights with the shares (1 - to) and (1 - from) of the disc below them.
    const cuts = cum.map(([from, to]) => [heightOfShare(1 - to), heightOfShare(1 - from)] as Pt);
    const chord = (y: number): Pt[] => { const half = Math.sqrt(Math.max(0, 1 - y * y)); return [[-half, y], [half, y]]; };
    return {
      slots, outline: PLATE_OUTLINE(), dividers: cuts.slice(0, -1).map(([lo]) => chord(lo)), along: 'east', slotOrder: (p) => p[0],
      regions: cuts.map(([lo, hi], i) => ({ share: cum[i][1] - cum[i][0], contains: (x: number, y: number) => x * x + y * y <= 1 + 1e-9 && y <= (i === 0 ? 1 : hi) && (i === cuts.length - 1 ? y >= -1 : y > lo) })),
    };
  },
};
/** The tray in section: its inside is TRAY_W wide and TRAY_H tall (plate units), centered a little under the plate's
 *  center; its wall and floor are TRAY_WALL thick and the wall stands TRAY_LIP over the food. */
export const TRAY_W = 2.5, TRAY_H = 1.3, TRAY_WALL = 0.07, TRAY_LIP = 0.16, TRAY_Y0 = -0.75;
/** A baking tray seen from the side, as a section: the groups are horizontal layers, the first (the largest named
 *  group) at the bottom, each layer as tall as its share of the count (exactly: the heights are the shares times
 *  TRAY_H). A layer's places lie on staggered rows of one spacing for the whole tray, so every particle stands for
 *  the same area and a layer's area is its count. The layers are counts of mapped places, not ingredients. */
export const tray: DishLayout = {
  id: 'tray',
  lay(weights) {
    const n = weights.reduce((a, w) => a + w, 0), cum = cumulative(weights), x0 = -TRAY_W / 2;
    const spacing = n > 0 ? Math.sqrt((TRAY_W * TRAY_H) / n) : TRAY_W;
    const slots = weights.map((w, i) => {
      const lo = TRAY_Y0 + cum[i][0] * TRAY_H, h = (cum[i][1] - cum[i][0]) * TRAY_H;
      if (!w) return [] as Pt[];
      // as many rows as fit at the tray's own spacing, never more than places; the places spread evenly over them
      const rows = Math.max(1, Math.min(w, Math.round(h / (spacing * 0.9)))), out: Pt[] = [];
      for (let r = 0; r < rows; r++) {
        const count = Math.floor(w / rows) + (r < w % rows ? 1 : 0), y = lo + ((r + 0.5) * h) / rows;
        // half a spacing kept free at each wall, so no particle crosses the tray's ink
        for (let k = 0; k < count; k++) out.push([x0 + spacing / 2 + ((k + 0.5 + (r % 2 ? 0.15 : -0.15)) * (TRAY_W - spacing)) / (count + 0.3), y]);
      }
      return out;
    });
    const top = TRAY_Y0 + TRAY_H, L = x0, R = -x0, B = TRAY_Y0, lip = top + TRAY_LIP, t = TRAY_WALL;
    // the cream on top: a zigzag over the tray's width, drawn
    const teeth = 9, zig: Pt[] = Array.from({ length: 2 * teeth + 1 }, (_, k) => [L + 0.08 + (k * (TRAY_W - 0.16)) / (2 * teeth), top + (k % 2 ? 0.11 : 0.03)] as Pt);
    // a particle's radius: under half the nearest pair's distance (a layer thinner than a particle makes them all smaller: no overlap, ever)
    const flatSlots = slots.flat();
    let minGap = spacing * 0.9;
    for (let i = 0; i < flatSlots.length; i++) for (let j = i + 1; j < flatSlots.length; j++) { const dy = flatSlots[j][1] - flatSlots[i][1]; if (Math.abs(dy) < minGap) minGap = Math.min(minGap, Math.hypot(flatSlots[j][0] - flatSlots[i][0], dy)); }
    return {
      slots, along: 'east', slotOrder: (p) => p[0], dot: Math.min(0.31 * spacing, 0.47 * minGap), garnish: n > 0 ? [zig] : [],
      // the tray's section: its inside and its outside, closed at the lip
      outline: [[[L, lip], [L, B], [R, B], [R, lip]], [[L - t, lip], [L - t, B - t], [R + t, B - t], [R + t, lip]], [[L - t, lip], [L, lip]], [[R, lip], [R + t, lip]]],
      dividers: cum.slice(0, -1).map(([, to]) => [[L, B + to * TRAY_H], [R, B + to * TRAY_H]] as Pt[]),
      labelAt: cum.map(([from, to]) => [0, B + ((from + to) / 2) * TRAY_H] as Pt),
      regions: cum.map(([from, to], i) => ({ share: to - from, contains: (x: number, y: number) => x >= L - 1e-9 && x <= R + 1e-9 && y >= B + from * TRAY_H - (i === 0 ? 1e-9 : 0) && (i === cum.length - 1 ? y <= top + 1e-9 : y < B + to * TRAY_H) })),
    };
  },
};
export const DISH_LAYOUTS: Record<DishLayoutId, DishLayout> = { bowl, layered, tray };

// ------------------------------------------------------------------------------------------------------- particles

export interface DishPlace { id: string; lng: number; lat: number; kind?: string | null; cuisine?: string | null }
export interface DishParticle { id: string; /** Index of its row in the plan's groups. */ group: number; lng: number; lat: number; /** Its place on the plate (plate units, y up). */ x: number; y: number; /** When it leaves, 0..1 of the stagger. */ delay: number }
export interface DishPlan { layout: DishLayoutId; key: DishGroupKey; groups: DishGroup[]; particles: DishParticle[]; outline: Pt[][]; dividers: Pt[][]; regions: DishRegion[]; /** A particle's radius on the plate, plate units. */ dot: number; /** Drawn ornament (never data). */ garnish: Pt[][]; /** Where each group's direct label stands (the tray). */ labelAt: Pt[] }

/** The places of a `dish-places.geojson` (pipeline/sources/dish_places.py): point features with an id; anything else
 *  is left out (never a guessed position). */
export function placesFromGeoJson(fc: unknown): DishPlace[] {
  const feats = (fc as { features?: unknown[] } | null | undefined)?.features;
  if (!Array.isArray(feats)) return [];
  const out: DishPlace[] = [];
  for (const f of feats as { geometry?: { type?: string; coordinates?: unknown }; properties?: Record<string, unknown> | null }[]) {
    const c = f?.geometry?.type === 'Point' ? (f.geometry.coordinates as unknown[]) : null, p = f?.properties ?? {};
    if (!c || typeof c[0] !== 'number' || typeof c[1] !== 'number' || !Number.isFinite(c[0]) || !Number.isFinite(c[1]) || typeof p.id !== 'string' || !p.id) continue;
    const text = (v: unknown) => (typeof v === 'string' && v !== '' ? v : null);
    out.push({ id: p.id, lng: c[0], lat: c[1], kind: text(p.kind), cuisine: text(p.cuisine) });
  }
  return out;
}

const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** The plan of a morph: the groups, and one particle per place with its end on the plate. The same places give the
 *  same plan, whatever their order in the file: a group's places are sorted by their direction from the center of all
 *  the places (bowl) or from west to east (layered), ties by id, and take the group's slots in the slots' own order.
 *  A place listed twice (the same id) is kept once. A place without finite coordinates is left out (it has no start). */
export function dishParticles(places: DishPlace[], look: Pick<DishMorphLook, 'layout' | 'groupKey' | 'minGroup' | 'maxNamed'> = DISH_MORPH): DishPlan {
  const seen = new Set<string>();
  const list = places.filter((p) => p && typeof p.id === 'string' && p.id !== '' && Number.isFinite(p.lng) && Number.isFinite(p.lat) && !seen.has(p.id) && !!seen.add(p.id)).sort(byId);
  const key = look.groupKey, layout = DISH_LAYOUTS[look.layout] ?? bowl;
  const groups = dishGroups(list.map((p) => p[key] ?? null), look.minGroup, look.maxNamed);
  const laid = layout.lay(groups.map((g) => g.n));
  const n = list.length || 1;
  const mx = list.reduce((a, p) => a + p.lng, 0) / n, my = list.reduce((a, p) => a + p.lat, 0) / n, kx = Math.cos((my * Math.PI) / 180);
  const along = (p: DishPlace) => (laid.along === 'angle' ? Math.atan2(p.lat - my, (p.lng - mx) * kx) : p.lng);
  const members: DishPlace[][] = groups.map(() => []);
  for (const p of list) members[groupIndex(p[key] ?? null, groups)].push(p);
  const particles: DishParticle[] = [];
  members.forEach((group, g) => {
    const sorted = [...group].sort((a, b) => along(a) - along(b) || byId(a, b));
    const slots = [...laid.slots[g]].sort((a, b) => laid.slotOrder(a) - laid.slotOrder(b) || a[1] - b[1] || a[0] - b[0]);
    sorted.forEach((p, rank) => {
      // The ingredients leave one after another, and within one, in the order they lie.
      const delay = 0.75 * (groups.length > 1 ? g / (groups.length - 1) : 0) + 0.25 * (sorted.length > 1 ? rank / (sorted.length - 1) : 0);
      particles.push({ id: p.id, group: g, lng: p.lng, lat: p.lat, x: slots[rank][0], y: slots[rank][1], delay });
    });
  });
  return { layout: layout.id, key, groups, particles, outline: laid.outline, dividers: laid.dividers, regions: laid.regions, dot: laid.dot ?? dishDot(list.length), garnish: laid.garnish ?? [], labelAt: laid.labelAt ?? [] };
}

// ----------------------------------------------------------------------------------------------------------- phase

export type DishStage = 'map' | 'out' | 'hold' | 'back';
export interface DishPhase {
  /** 0 = every particle at its place on the map, 1 = every particle on the plate (linear; each particle eases). */
  k: number;
  stage: DishStage;
  /** true: one set of particles travels; false (reduced motion): two still sets crossfade. */
  moving: boolean;
  /** The still sets' opacities under reduced motion (1 and 0 otherwise). */
  mapAlpha: number;
  dishAlpha: number;
  /** The plate outline's opacity. */
  plate: number;
  /** The shares' caption (in the legend), 0..1: said while the dish is whole. */
  shares: number;
  /** The seconds into the step (the dish's slide in a wide frame runs on them). */
  u: number;
}

/** The seconds a step needs for the three beats (the travel's start, the travel, the hold, the way back). */
export const dishEnd = (look: Pick<DishMorphLook, 'startAt' | 'travel' | 'hold' | 'back'>) => look.startAt + look.travel + look.hold + look.back;

/** The morph `u` seconds into the step. Under reduced motion nothing travels: the map's points fade out as the dish
 *  fades in over the same windows, and back; the legend is the same. */
export function dishPhase(look: DishMorphLook, u: number, reduced = false): DishPhase {
  let k: number, stage: DishStage;
  if (!look.auto) { k = clamp01(look.progress); stage = k <= 0 ? 'map' : k >= 1 ? 'hold' : 'out'; }
  else {
    // a step that starts with the dish whole skips the way out: it holds, then travels back
    const t = look.whole ? look.travel + Math.max(0, u) : u - look.startAt;
    if (!(t > 0)) { k = 0; stage = 'map'; }
    else if (t < look.travel) { k = t / look.travel; stage = 'out'; }
    else if (t <= look.travel + look.hold) { k = 1; stage = 'hold'; }
    else if (t < look.travel + look.hold + look.back) { k = 1 - (t - look.travel - look.hold) / look.back; stage = 'back'; }
    else { k = 0; stage = 'map'; }
  }
  const s = smooth(k);
  return { k, stage, moving: !reduced, mapAlpha: reduced ? 1 - s : 1, dishAlpha: reduced ? s : 0, plate: reduced ? s : smooth(k / 0.3), shares: smooth((k - 0.8) / 0.2), u: Number.isFinite(u) ? Math.max(0, u) : 0 };
}

/** One particle's own place between the map (0) and the plate (1) at the morph's `k`: it waits its `delay` share of
 *  the stagger, then eases; every particle is at 0 when k = 0 and at 1 when k = 1. */
export function particleK(k: number, delay: number, stagger: number): number {
  const s = clamp(stagger, 0, 0.9);
  return easeInOut((clamp01(k) - clamp01(delay) * s) / (1 - s));
}

// ---------------------------------------------------------------------------------------------------------- screen

export interface PlateFrame { /** The plate's center, px from the frame's top left. */ cx: number; cy: number; /** px per plate unit. */ scale: number }
/** Where the plate lies in a frame of w x h px: its outer rim has the radius `look.radius` of the shorter side. */
export function plateFrame(look: Pick<DishMorphLook, 'radius' | 'cx' | 'cy'> & Partial<Pick<DishMorphLook, 'slideTo' | 'slideS'>>, w: number, h: number, u = Infinity): PlateFrame {
  // in a wide frame the dish may slide aside (the history's card beside the tray), eased over `slideS` s of the step
  const slide = (look.slideTo ?? -1) >= 0 && w > h * 1.5 ? smooth((look.slideS ?? 0) > 0 ? u / look.slideS! : 1) : 0;
  return { cx: (look.cx + ((look.slideTo ?? 0) - look.cx) * slide) * w, cy: look.cy * h, scale: (look.radius * Math.min(w, h)) / RIM_OUT };
}
/** A plate point (y up) in frame px (y down). */
export const plateToFrame = (f: PlateFrame, x: number, y: number): Pt => [f.cx + x * f.scale, f.cy - y * f.scale];
/** A particle on the frame: `from` is its place on the map in px (projected once, when the morph starts), `kk` its own
 *  place between the two ends (particleK). The radius goes from the map's dot to the plate's. */
export function particleAt(from: Pt, p: Pick<DishParticle, 'x' | 'y'>, kk: number, f: PlateFrame, mapDot: number, dot: number): { x: number; y: number; r: number } {
  const to = plateToFrame(f, p.x, p.y), c = clamp01(kk);
  return { x: from[0] + (to[0] - from[0]) * c, y: from[1] + (to[1] - from[1]) * c, r: mapDot + (dot * f.scale - mapDot) * c };
}

/** Lines as thin bands of `width` (plate units), two triangles per segment: x, y, 0 for each corner. WebGL draws a
 *  line one pixel wide whatever the frame's size; a band keeps the ink's weight at every export size. */
export function strokeTriangles(lines: Pt[][], width: number): number[] {
  const out: number[] = [], half = width / 2;
  for (const line of lines) for (let i = 0; i + 1 < line.length; i++) {
    const [ax, ay] = line[i], [bx, by] = line[i + 1], len = Math.hypot(bx - ax, by - ay);
    if (!(len > 0)) continue;
    const nx = (-(by - ay) / len) * half, ny = ((bx - ax) / len) * half;
    out.push(ax + nx, ay + ny, 0, ax - nx, ay - ny, 0, bx + nx, by + ny, 0, bx + nx, by + ny, 0, ax - nx, ay - ny, 0, bx - nx, by - ny, 0);
  }
  return out;
}

// ----------------------------------------------------------------------------------------------- colors and legend

/** The slots of the app's categorical palette (core/unit-colour.ts, eight hues after Okabe and Ito) that stay apart
 *  from each other, and from the gray, for normal vision and the three color vision deficiencies (Oklab distance of
 *  0.04 or more, checked in the test): orange, blue, green, violet. More named groups than these do not get a color:
 *  they are "other". */
export const PALETTE_SLOTS = [0, 4, 2, 6] as const;
const GRAY_SLOT = 7;
export type DishShape = 'circle' | 'square' | 'triangle' | 'diamond' | 'ring' | 'ring-open';
const SHAPES: DishShape[] = ['circle', 'square', 'triangle', 'diamond'];

/** The color and the shape of each group, in the plan's order: the named groups take the palette's hues and four solid
 *  shapes; "other" is the palette's gray as a thick ring; "untagged" the same gray as a thin open ring (told from
 *  "other" by its shape and its label, not by color). `dark`: the theme's mode. */
export function dishMarks(groups: DishGroup[], dark: boolean, palette: DishPalette = 'unit'): { color: string; shape: DishShape }[] {
  if (palette === 'taste') return tasteMarks(groups);
  const pal = dark ? UNIT_DARK : UNIT_LIGHT;
  let named = 0;
  return groups.map((g) => {
    if (g.id === OTHER) return { color: pal[GRAY_SLOT], shape: 'ring' };
    if (g.id === UNTAGGED) return { color: pal[GRAY_SLOT], shape: 'ring-open' };
    const i = named++;
    // dishGroups never names more groups than PALETTE_SLOTS; a hand-made list beyond it falls to the gray ring.
    return i < PALETTE_SLOTS.length ? { color: pal[PALETTE_SLOTS[i]], shape: SHAPES[i] } : { color: pal[GRAY_SLOT], shape: 'ring' };
  });
}

/** Here the ramp says the RANK of a kind by its count, not a density: the step's legend names each color. The palest
 *  step is 1.46:1 on the paper, so every token is outlined in the ink. */
function tasteMarks(groups: DishGroup[]): { color: string; shape: DishShape }[] {
  let named = 0;
  return groups.map((g) => {
    if (g.id === OTHER) return { color: TASTE_INK, shape: 'ring' };
    if (g.id === UNTAGGED) return { color: TASTE_HEIGHT_SWATCH, shape: 'ring-open' };
    const i = named++;
    return i < TASTE_RAMP.length ? { color: TASTE_RAMP[TASTE_RAMP.length - 1 - i], shape: SHAPES[i] } : { color: TASTE_INK, shape: 'ring' };
  });
}

/** The words for the OpenStreetMap kinds of food places; any other tag value (a `cuisine`) is written as the tag has it. */
const KIND_WORDS: Record<string, Record<Lang, string>> = {
  restaurant: { en: 'Restaurants', ro: 'Restaurante' }, cafe: { en: 'Cafes', ro: 'Cafenele' }, bakery: { en: 'Bakeries', ro: 'Brutării' },
  fast_food: { en: 'Fast food', ro: 'Fast-food' }, bar: { en: 'Bars', ro: 'Baruri' }, pub: { en: 'Pubs', ro: 'Puburi' },
  ice_cream: { en: 'Ice cream', ro: 'Înghețată' }, marketplace: { en: 'Markets', ro: 'Piețe' }, food_court: { en: 'Food courts', ro: 'Zone de restaurante' }, biergarten: { en: 'Beer gardens', ro: 'Grădini de bere' },
};
export function groupLabel(g: DishGroup, key: DishGroupKey, lang: Lang): string {
  if (g.id === OTHER) return lang === 'ro' ? `Altele (${g.kinds} ${key === 'kind' ? 'tipuri' : 'valori'})` : `Other (${g.kinds} ${key === 'kind' ? 'kinds' : 'values'})`;
  if (g.id === UNTAGGED) return lang === 'ro' ? `Fără eticheta ${key === 'kind' ? 'de tip' : 'cuisine'}` : `No ${key === 'kind' ? 'kind' : 'cuisine'} tag`;
  if (key === 'kind' && KIND_WORDS[g.id]) return KIND_WORDS[g.id][lang];
  return `cuisine = ${g.id}`;
}
const pctText = (v: number, lang: Lang) => `${v.toFixed(1).replace('.', lang === 'ro' ? ',' : '.')}%`;

export interface DishLegendRow { id: string; label: string; color: string; shape: DishShape; n: number; pct: number; /** "Restaurants, mapped: 276 (32.6%)". */ text: string }
export interface DishLegend { title: string; sub: string; rows: DishLegendRow[]; /** What is drawn and what is not known, one sentence each. */ notes: string[]; /** The shares in one line, for the caption while the dish holds. */ shares: string }

/** The legend of the morph, the same on the map and on the plate (vocabulary of the day-19 legend: mapped = it exists
 *  in OpenStreetMap; drawn = a sketch without values). No title "Legend"; the subject is the title, the unit the
 *  subtitle; the thresholds are printed. */
export function dishLegend(plan: Pick<DishPlan, 'groups' | 'key'>, look: Pick<DishMorphLook, 'minGroup' | 'maxNamed'> & { palette?: DishPalette }, lang: Lang, dark: boolean): DishLegend {
  const marks = dishMarks(plan.groups, dark, look.palette), total = plan.groups.reduce((a, g) => a + g.n, 0), ro = lang === 'ro';
  const num = (v: number) => v.toLocaleString(ro ? 'ro-RO' : 'en-US');
  const rows = plan.groups.map((g, i): DishLegendRow => {
    const label = groupLabel(g, plan.key, lang);
    return { id: g.id, label, ...marks[i], n: g.n, pct: g.pct, text: `${label}, ${ro ? 'cartate' : 'mapped'}: ${num(g.n)} (${pctText(g.pct, lang)})` };
  });
  return {
    title: ro ? 'UNDE MĂNÂNCĂ ORAȘUL' : 'WHERE THE CITY EATS',
    sub: ro ? `${num(total)} locuri cartate în OpenStreetMap · un punct = un loc` : `${num(total)} places mapped in OpenStreetMap · one dot = one place`,
    rows,
    notes: [
      ro ? 'Farfuria e desenată: suprafața unui ingredient = numărul de locuri cartate, nu gust, calitate sau vânzări; poziția pe farfurie nu e un loc.' : 'The plate is drawn: the area of an ingredient = the count of mapped places, not taste, quality or sales; a position on the plate is not a place.',
      ro ? 'Cât de complet e OpenStreetMap pentru locurile de mâncare de aici nu se știe.' : 'How complete OpenStreetMap is for food places here is unknown.',
      ro ? `Au nume doar cele mai mari ${look.maxNamed} grupuri cu cel puțin ${look.minGroup} de locuri; restul sunt „altele”.` : `Only the ${look.maxNamed} largest groups with at least ${look.minGroup} places are named; the rest are "other".`,
    ],
    shares: rows.map((r) => `${r.label} ${pctText(r.pct, lang)}`).join(' · '),
  };
}

/** The direct labels of the tray's layers: the group's word and its share as the MANIFEST gives it (`<prefix><group>_pct`
 *  of the place's dish-places stats; a share the manifest does not have gives no label: never a computed figure on
 *  the screen). The Romanian decimal comma. */
export function dishLabels(plan: Pick<DishPlan, 'groups' | 'key'>, stats: Record<string, unknown> | null | undefined, lang: Lang): (string | null)[] {
  return plan.groups.map((g) => {
    const v = stats?.[`${plan.key}_${g.id}_pct`];
    if (typeof v !== 'number' || !Number.isFinite(v)) return null;
    const word = g.id === OTHER ? (lang === 'ro' ? 'Altele' : 'Other') : g.id === UNTAGGED ? (lang === 'ro' ? 'Fără etichetă' : 'Untagged') : groupLabel(g, plan.key, lang);
    return `${word} ${pctText(v, lang)}`;
  });
}

/** The accessible table of the same dish: one row per group with its count and share, and the total. */
export function dishListView(plan: Pick<DishPlan, 'groups' | 'key'>, lang: Lang): ListViewSpec {
  const rows: Row[] = plan.groups.map((g) => ({ id: g.id, group: groupLabel(g, plan.key, lang), n: g.n, share: g.pct }));
  return {
    caption: { ro: 'Locurile de mâncare cartate în OpenStreetMap, pe grupuri: număr și parte din total (număr de locuri, nu gust)', en: 'Food places mapped in OpenStreetMap, by group: count and share of the total (counts of places, not taste)' },
    columns: [{ key: 'group', label: { ro: 'Grup', en: 'Group' } }, { key: 'n', label: { ro: 'Locuri', en: 'Places' }, format: 'number' }, { key: 'share', label: { ro: 'Parte (%)', en: 'Share (%)' }, format: 'number' }],
    rows,
  };
}

// ----------------------------------------------------------------------------------------------------------- clock

// The clip's clock for the morph: the preview and the export push the seconds into the step frame by frame
// (core/video-timeline/dish-morph-at.ts); null = no clip is driving, the layer counts from the step's arrival.
let clock: number | null = null;
let listener: ((u: number) => void) | null = null;
export const dishClock = () => clock;
export function setDishClock(u: number | null) { if (u === clock) return; clock = u; if (u !== null) listener?.(u); }
export function onDishClock(fn: ((u: number) => void) | null) { listener = fn; }
