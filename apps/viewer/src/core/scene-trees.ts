// Stylized trees for a close-up scene: every tree is a SYMBOL, a ball crown on a trunk with an ink outline and two
// flat tones. Where they stand comes from data, how they look does not:
// - a group with `source` + `where` stands one drawn tree on each matching point of a place source (the flowering trees
//   a person recorded);
// - a group with `scatter` fills the part of a mapped polygon near a point with drawn trees on a jittered grid (a
//   wood's edge): the polygon is mapped, the single trees are NOT surveyed trees, and the legend has to say "drawn";
// - a group with `tiles` stands one on each point of a vector source in view (the mapped trees that are not the
//   step's data), in the paper's own tone so color stays with the data.
// Everything here is pure and seeded: the same look and the same data give the same trees in every render (N7).

export type Where = Record<string, string | number | boolean | null>;

export interface SceneTreeGroup {
  id: string;
  /** A key of the place's sources (a GeoJSON file) and the properties its features must have. */
  source?: string;
  where?: Where;
  /** Keeps the features whose `months` list holds this month (1-12). */
  month?: number;
  /** Trees at these points (lng, lat), with or instead of a source. */
  at?: [number, number][];
  /** A vector source of the place (its key) and its source layer: the points of it in view. */
  tiles?: string;
  sourceLayer?: string;
  /** Fill the matching polygons with drawn trees within `radius` metres of `near`, one per `spacing` metres. */
  scatter?: { near: [number, number]; radius: number; spacing: number };
  /** The crown's flat color; the outline and the trunk default to the look's. */
  crown: string;
  outline?: string;
  /** Times the look's size. */
  size?: number;
  /** At most this many trees of the group (the nearest to `near`, or to the points' own center, are kept). */
  max?: number;
}

export interface SceneTreesLook {
  enabled: boolean;
  groups: SceneTreeGroup[];
  /** The ink: outline and trunk. '' = the theme's ink. */
  outline: string;
  /** The outline's width in pixels at the map's center (0 = none). */
  outlinePx: number;
  /** 1 = a crown about 5 m across on a 2 m trunk. */
  size: number;
  /** The crown is never drawn smaller than this many pixels across at the map's center (0 = true metres only): a
   *  symbol keeps its size on screen when the camera pulls back, as the module's dot does. */
  minPx: number;
  /** The second flat tone: the crown's color times this, on the side away from the light (1 = one tone). */
  shade: number;
  /** Ink dots in the second tone: the cell in pixels (0 = flat). */
  tonePx: number;
  /** At most this many trees in all, before the quality tier's cut. */
  max: number;
  /** The trees rise from the ground over `grow` seconds, starting `after` seconds into the step (0 = they stand at
   *  once); `startAt` is the story second the step starts at (the export's clock). */
  grow: number;
  after: number;
  startAt: number;
  minZoom: number;
  seed: number;
}

export const SCENE_TREES: SceneTreesLook = {
  enabled: false, groups: [], outline: '', outlinePx: 1.6, size: 1, minPx: 0, shade: 0.82, tonePx: 0, max: 1500, grow: 0, after: 0, startAt: 0, minZoom: 13.5, seed: 19,
};

/** The look a theme's fx asks for (theme.fx.sceneTrees over the defaults); groups without a crown color are dropped. */
export function sceneTreesLook(fx: unknown): SceneTreesLook {
  const own = ((fx ?? {}) as { sceneTrees?: Partial<SceneTreesLook> }).sceneTrees ?? {};
  const groups = (Array.isArray(own.groups) ? own.groups : []).filter((g) => g && typeof g.id === 'string' && typeof g.crown === 'string' && g.crown);
  return { ...SCENE_TREES, ...own, groups };
}

const RAD = Math.PI / 180;
const EARTH = 6371008.8;

/** A stable 0..1 number for two numbers (the same hash the leaves use). */
export function hash01(a: number, b: number): number {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Metres east and north of `o`, and back (equirectangular: right to a few centimetres within a kilometre). */
export const toMeters = (p: readonly number[], o: readonly number[]): [number, number] => [(p[0] - o[0]) * RAD * Math.cos(o[1] * RAD) * EARTH, (p[1] - o[1]) * RAD * EARTH];
export const fromMeters = (x: number, y: number, o: readonly number[]): [number, number] => [o[0] + x / (RAD * Math.cos(o[1] * RAD) * EARTH), o[1] + y / (RAD * EARTH)];
export const metersBetween = (a: readonly number[], b: readonly number[]) => { const [x, y] = toMeters(b, a); return Math.hypot(x, y); };

export interface FeatureLike { geometry?: { type: string; coordinates: unknown } | null; properties?: Record<string, unknown> | null }

/** Whether a feature's properties hold every pair of `where`, and `month` when asked (MapLibre hands lists back as
 *  JSON text, so `months` may be a string). */
export function matches(props: Record<string, unknown> | null | undefined, where?: Where, month?: number): boolean {
  const p = props ?? {};
  for (const [k, v] of Object.entries(where ?? {})) if ((p[k] ?? null) !== v) return false;
  if (month != null) {
    let months: unknown = p.months;
    if (typeof months === 'string') { try { months = JSON.parse(months); } catch { months = []; } }
    if (!Array.isArray(months) || !months.includes(month)) return false;
  }
  return true;
}

/** The matching Point features' places, each once, in the file's order. */
export function pointsOf(features: readonly FeatureLike[], where?: Where, month?: number): [number, number][] {
  const seen = new Set<string>(), out: [number, number][] = [];
  for (const f of features) {
    if (f.geometry?.type !== 'Point' || !matches(f.properties, where, month)) continue;
    const c = f.geometry.coordinates as number[];
    if (!Number.isFinite(c[0]) || !Number.isFinite(c[1])) continue;
    const k = `${c[0].toFixed(6)},${c[1].toFixed(6)}`;
    if (seen.has(k)) continue;
    seen.add(k); out.push([c[0], c[1]]);
  }
  return out;
}

/** The matching features' polygons as lists of rings (the outer first, then its holes). */
export function polygonsOf(features: readonly FeatureLike[], where?: Where): number[][][][] {
  const out: number[][][][] = [];
  for (const f of features) {
    if (!matches(f.properties, where)) continue;
    if (f.geometry?.type === 'Polygon') out.push(f.geometry.coordinates as number[][][]);
    else if (f.geometry?.type === 'MultiPolygon') out.push(...(f.geometry.coordinates as number[][][][]));
  }
  return out;
}

function inRing(x: number, y: number, ring: readonly (readonly number[])[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Whether a point is inside a polygon (its outer ring) and outside its holes. */
export const inPolygon = (p: readonly number[], rings: readonly (readonly (readonly number[])[])[]) => rings.length > 0 && inRing(p[0], p[1], rings[0]) && !rings.slice(1).some((h) => inRing(p[0], p[1], h));

/** The point of the polygons' outlines nearest to `to`: where it is, how far (m), and the bearing from it to `to`
 *  (degrees clockwise from north). Null without a polygon. */
export function nearestEdge(polygons: readonly number[][][][], to: readonly number[]): { at: [number, number]; meters: number; bearing: number } | null {
  let best = Infinity, bx = 0, by = 0;
  for (const rings of polygons) for (const ring of rings) for (let i = 1; i < ring.length; i++) {
    const [ax, ay] = toMeters(ring[i - 1], to), [cx, cy] = toMeters(ring[i], to);
    const dx = cx - ax, dy = cy - ay, len = dx * dx + dy * dy;
    const t = len === 0 ? 0 : Math.min(1, Math.max(0, -(ax * dx + ay * dy) / len));
    const px = ax + t * dx, py = ay + t * dy, d = Math.hypot(px, py);
    if (d < best) { best = d; bx = px; by = py; }
  }
  if (!Number.isFinite(best)) return null;
  return { at: fromMeters(bx, by, to), meters: best, bearing: ((Math.atan2(-bx, -by) / RAD) + 360) % 360 };
}

/** The densest place of a set of points: the point with the most neighbors within `radius` metres (ties: the first in
 *  the list), then the mean of those neighbors, twice. Null without points. */
export function densestCluster(points: readonly (readonly number[])[], radius: number): { center: [number, number]; count: number; members: number[] } | null {
  if (!points.length) return null;
  const near = (c: readonly number[]) => points.map((p, i) => (metersBetween(c, p) <= radius ? i : -1)).filter((i) => i >= 0);
  let top = 0, members: number[] = [];
  points.forEach((p, i) => { const n = near(p); if (n.length > members.length) { members = n; top = i; } });
  let center: [number, number] = [points[top][0], points[top][1]];
  for (let k = 0; k < 2; k++) {
    center = [members.reduce((s, i) => s + points[i][0], 0) / members.length, members.reduce((s, i) => s + points[i][1], 0) / members.length];
    const again = near(center);
    if (!again.length) break;
    members = again;
  }
  return { center, count: members.length, members };
}

/** Drawn trees inside the polygons within `radius` metres of `near`: a square grid of `spacing` metres anchored to
 *  `near`, each point moved by up to 0.4 of a cell (seeded), kept when it falls inside a polygon; the nearest to `near`
 *  first, at most `max`. The grid is anchored to the ground, so a camera move never reshuffles the wood. */
export function scatterIn(polygons: readonly number[][][][], near: readonly number[], radius: number, spacing: number, max: number, seed = 19): [number, number][] {
  const step = Math.max(2, spacing), r = Math.max(step, radius);
  // Only the polygons whose box reaches the circle, in local metres.
  const local = polygons.map((rings) => rings.map((ring) => ring.map((p) => toMeters(p, near))))
    .filter((rings) => { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const [x, y] of rings[0] ?? []) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return x0 <= r && x1 >= -r && y0 <= r && y1 >= -r; });
  if (!local.length) return [];
  const n = Math.ceil(r / step), found: { x: number; y: number; d: number }[] = [];
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
    const x = (i + (hash01(i + seed, j * 1.7 + 0.31) - 0.5) * 0.8) * step, y = (j + (hash01(i * 1.3 + 0.77, j + seed) - 0.5) * 0.8) * step;
    const d = Math.hypot(x, y);
    if (d > r) continue;
    if (local.some((rings) => inPolygon([x, y], rings))) found.push({ x, y, d });
  }
  found.sort((a, b) => a.d - b.d || a.x - b.x || a.y - b.y);
  return found.slice(0, Math.max(0, Math.floor(max))).map((f) => fromMeters(f.x, f.y, near));
}

/** The nearest `max` points to the points' own mean (or to `near`), in a stable order. */
export function keepNearest(points: readonly [number, number][], max: number, near?: readonly number[]): [number, number][] {
  if (points.length <= max) return [...points];
  const c = near ?? [points.reduce((s, p) => s + p[0], 0) / points.length, points.reduce((s, p) => s + p[1], 0) / points.length];
  return points.map((p) => ({ p, d: metersBetween(c, p) })).sort((a, b) => a.d - b.d || a.p[0] - b.p[0] || a.p[1] - b.p[1]).slice(0, Math.max(0, Math.floor(max))).map((x) => x.p);
}

/** The share of the trees a quality level keeps (0 full .. 3 lowest; an export draws at 0). */
export const TIER_SHARE = [1, 0.6, 0.35, 0.2];
export const tierCap = (max: number, level: number) => Math.max(1, Math.floor(max * (TIER_SHARE[Math.min(3, Math.max(0, Math.round(level)))] ?? 1)));

export interface SceneTree { lng: number; lat: number; group: number; /** Trunk height and crown radius (m), before the pixel floor. */ trunk: number; crown: number; seed: number }

/** One tree's own shape from where it stands: the trunk 1.8 to 2.6 m, the crown's radius 2.1 to 3.1 m, times the size. */
export function treeAt(lng: number, lat: number, group: number, size: number): SceneTree {
  const seed = Math.abs(Math.round(lng * 1e5) * 31 + Math.round(lat * 1e5)) % 100003;
  return { lng, lat, group, seed, trunk: (1.8 + 0.8 * hash01(seed, 1)) * size, crown: (2.1 + 1.0 * hash01(seed, 2)) * size };
}

/** The trees of a look from the groups' resolved points (one list per group, in the look's order): each group cut to
 *  its own `max`, then all to the look's `max` at this quality level, group by group in turn so no group is lost. */
export function sceneTreesOf(look: SceneTreesLook, groupPoints: readonly (readonly [number, number][])[], level = 0): SceneTree[] {
  const lists = look.groups.map((g, gi) => keepNearest([...(groupPoints[gi] ?? [])], g.max ?? look.max, g.scatter?.near).map(([lng, lat]) => treeAt(lng, lat, gi, look.size * (g.size ?? 1))));
  const cap = tierCap(look.max, level), total = lists.reduce((s, l) => s + l.length, 0);
  if (total <= cap) return lists.flat();
  // Over the cap: every group keeps the same share of its trees (at least one), the nearest first.
  const k = cap / total;
  return lists.flatMap((l) => l.slice(0, Math.max(l.length ? 1 : 0, Math.floor(l.length * k))));
}

/** How much a symbol is scaled so its crown is at least `minPx` pixels across at `mpp` metres per pixel (1 = as is). */
export const symbolScale = (crownRadius: number, minPx: number, mpp: number) => (minPx > 0 && crownRadius > 0 ? Math.max(1, (minPx * mpp) / (2 * crownRadius)) : 1);

/** How far a tree has risen (0..1) `t` seconds into the step: nothing before `after`, eased over `grow`, each tree a
 *  little later than the one before by its seed (a wave of at most 40 % of `grow`). */
export function growAt(t: number, seed: number, look: Pick<SceneTreesLook, 'grow' | 'after'>): number {
  if (!(look.grow > 0)) return 1;
  const k = Math.min(1, Math.max(0, (t - look.after - hash01(seed, 3) * look.grow * 0.4) / (look.grow * 0.6)));
  return k * k * (3 - 2 * k);
}

/** The second flat tone of a color (#rrggbb times k), as #rrggbb. */
export function shadeOf(hex: string, k: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const v = parseInt(m[1], 16), c = (s: number) => Math.min(255, Math.max(0, Math.round(((v >> s) & 255) * k))).toString(16).padStart(2, '0');
  return `#${c(16)}${c(8)}${c(0)}`;
}

/** The legend's words for the drawn trees, in the day's vocabulary (recorded / mapped / drawn). */
export const SCENE_TREES_NOTE = {
  en: 'The trees are drawn symbols: one where a person recorded a tree in bloom, a filling where a wood is mapped. Not surveyed trees, not to scale.',
  ro: 'Pomii sunt simboluri desenate: câte unul unde un om a notat un pom în floare, o umplere unde e cartată o pădure. Nu sunt arbori inventariați și nu sunt la scară.',
};
