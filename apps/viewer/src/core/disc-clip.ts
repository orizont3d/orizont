// "Only the globe": while fx.glassDome is on with onlyGlobe, nothing is drawn farther than its radius from its centre,
// by any layer. One disc per map, set from the theme (map/three-layers/glass-dome.ts and the start of the step's
// chain), read by every layer that builds geometry from features, at selection / build time (no cost per frame). The
// rule is strict: a feature is kept only when every vertex is inside; a line or a ground polygon is cut at the circle.

export type Disc = { centre: [number, number]; radius: number };
type Pt = [number, number];

/** The disc a theme's fx asks for: fx.glassDome on with onlyGlobe, else null. */
export function discFromFx(fx: { glassDome?: { enabled?: boolean; onlyGlobe?: boolean; centre?: Pt; radius?: number } }): Disc | null {
  const g = fx.glassDome;
  if (!g?.enabled || !g.onlyGlobe || !g.centre || !(Number(g.radius) > 0)) return null;
  return { centre: [g.centre[0], g.centre[1]], radius: Number(g.radius) };
}

const discs = new WeakMap<object, Disc>();
export function setDisc(m: object, d: Disc | null) { if (d) discs.set(m, d); else discs.delete(m); }
export function discOf(m: object): Disc | null { return discs.get(m) ?? null; }
/** A short key of the disc (none: ''), for the layers' build keys. */
export const discKey = (d: Disc | null | undefined) => (d ? `${d.centre[0]},${d.centre[1]},${d.radius}` : '');

/** Metres east / north of the centre (an equirectangular frame at the centre's latitude; under 1 m off at 300 m). */
function frame(d: Disc) {
  const [cx, cy] = d.centre, kx = 111320 * Math.cos((cy * Math.PI) / 180), ky = 110574;
  return { to: (lng: number, lat: number): Pt => [(lng - cx) * kx, (lat - cy) * ky], from: (x: number, y: number): Pt => [cx + x / kx, cy + y / ky] };
}

export function inDisc(d: Disc | null | undefined, lng: number, lat: number): boolean {
  if (!d) return true;
  const [x, y] = frame(d).to(lng, lat);
  return x * x + y * y <= d.radius * d.radius;
}

/** Every vertex of every ring inside (a building, a maquette: kept whole or not at all). */
export function allInDisc(d: Disc | null | undefined, pts: ArrayLike<ArrayLike<number>>): boolean {
  if (!d) return true;
  if (!pts.length) return false;
  for (let i = 0; i < pts.length; i++) if (!inDisc(d, pts[i][0] as number, pts[i][1] as number)) return false;
  return true;
}

/** A building's polygons (each its rings, [lng, lat]): every outer ring's vertex inside. */
export function buildingInDisc(d: Disc | null | undefined, polys: ArrayLike<ArrayLike<ArrayLike<ArrayLike<number>>>>): boolean {
  if (!d) return true;
  if (!polys.length) return false;
  for (let i = 0; i < polys.length; i++) if (!polys[i][0] || !allInDisc(d, polys[i][0])) return false;
  return true;
}

/** A GeoJSON geometry wholly inside (any type; every coordinate checked). */
export function geometryInDisc(d: Disc | null | undefined, g: { type: string; coordinates?: unknown } | null | undefined): boolean {
  if (!d) return true;
  if (!g || g.coordinates === undefined) return false;
  const walk = (c: unknown): boolean => (Array.isArray(c) && typeof c[0] === 'number' ? inDisc(d, c[0] as number, c[1] as number) : Array.isArray(c) && c.length > 0 && c.every(walk));
  return walk(g.coordinates);
}

/** A line cut at the circle: the stretches inside, each with the crossing points added (none: the line as it is). */
export function clipLineToDisc(d: Disc | null | undefined, line: Pt[]): Pt[][] {
  if (!d) return [line];
  const f = frame(d), R2 = d.radius * d.radius, out: Pt[][] = [];
  let cur: Pt[] = [];
  const at = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1];
    const [ax, ay] = f.to(a[0], a[1]), [bx, by] = f.to(b[0], b[1]);
    const dx = bx - ax, dy = by - ay, A = dx * dx + dy * dy, B = 2 * (ax * dx + ay * dy), C = ax * ax + ay * ay - R2;
    let t0: number, t1: number;
    if (A < 1e-12) { if (C > 0) { t0 = 1; t1 = 0; } else { t0 = 0; t1 = 1; } }
    else {
      const disc = B * B - 4 * A * C;
      if (disc < 0) { t0 = 1; t1 = 0; } else { const s = Math.sqrt(disc); t0 = Math.max(0, (-B - s) / (2 * A)); t1 = Math.min(1, (-B + s) / (2 * A)); }
    }
    if (t0 >= t1) { if (cur.length > 1) out.push(cur); cur = []; continue; }
    const p0 = t0 === 0 ? a : at(a, b, t0), p1 = t1 === 1 ? b : at(a, b, t1);
    if (!cur.length || t0 > 0) { if (cur.length > 1) out.push(cur); cur = [p0]; }
    cur.push(p1);
    if (t1 < 1) { out.push(cur); cur = []; }
  }
  if (cur.length > 1) out.push(cur);
  return out;
}

/** A ring cut to the circle (Sutherland-Hodgman against a 96-gon inside it); fewer than 3 points left: null. */
export function clipRingToDisc(d: Disc | null | undefined, ring: Pt[]): Pt[] | null {
  if (!d) return ring;
  const f = frame(d), N = 96, r = d.radius; // the polygon's corners on the circle, its edges inside it
  let pts = ring.map(([lng, lat]) => f.to(lng, lat));
  if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts = pts.slice(0, -1);
  for (let k = 0; k < N && pts.length; k++) {
    const a0 = (2 * Math.PI * k) / N, a1 = (2 * Math.PI * (k + 1)) / N;
    const ex = [r * Math.cos(a0), r * Math.sin(a0)], fx = [r * Math.cos(a1), r * Math.sin(a1)];
    const side = (p: Pt) => (fx[0] - ex[0]) * (p[1] - ex[1]) - (fx[1] - ex[1]) * (p[0] - ex[0]); // > 0: inside (ccw)
    const next: Pt[] = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length], sp = side(p), sq = side(q);
      if (sp >= 0) next.push(p);
      if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq); next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
    pts = next;
  }
  if (pts.length < 3) return null;
  const back = pts.map(([x, y]) => f.from(x, y));
  back.push([back[0][0], back[0][1]]);
  return back;
}

/** A filter with the disc's MapLibre clause (`['<', ['distance', ...], r]`) taken out (put back as `true`): the
 *  three layers that read a style layer's filter evaluate it without the tile's geometry, where `distance` is NaN
 *  and every feature would fail; they apply the disc themselves. */
export function withoutDistance<T>(filter: T): T {
  const strip = (e: unknown): unknown => {
    if (!Array.isArray(e)) return e;
    if (Array.isArray(e[1]) && e[1][0] === 'distance' && ['<', '<=', '>', '>='].includes(e[0] as string)) return true;
    return e.map(strip);
  };
  return strip(filter) as T;
}

/** The MapLibre filter clause for the disc on a style layer (`distance` below the radius: a point inside, a line or a
 *  polygon touching it; MapLibre has no "wholly inside" for polygons, `within` takes points and lines only). */
export function discFilter(d: Disc): unknown[] {
  return ['<', ['distance', { type: 'Point', coordinates: d.centre }], d.radius];
}

/** The MapLibre filter clause that keeps a point or a line only when it lies wholly inside the disc (`within` a
 *  96-gon on the circle; MapLibre's `within` takes points and lines, not polygons). */
export function discWithin(d: Disc): unknown[] {
  const f = frame(d), ring: Pt[] = [];
  for (let k = 0; k <= 96; k++) { const a = (2 * Math.PI * (k % 96)) / 96; ring.push(f.from(d.radius * Math.cos(a), d.radius * Math.sin(a))); }
  return ['within', { type: 'Polygon', coordinates: [ring] }];
}

/** Which clause a style layer takes for the disc (glass-dome.ts clipToDisc): none for the layers that hold no features
 *  (raster, background, hillshade, custom) or the mask itself; the 3D buildings and the labels everywhere; every other
 *  vector layer only when it is drawn above the mask (the mask covers the ones under it). */
export function discClause(l: { id: string; type: string }, aboveMask: boolean): 'within' | 'distance' | null {
  if (!['fill-extrusion', 'symbol', 'line', 'fill', 'circle', 'heatmap'].includes(l.type)) return null;
  if (/^three:/.test(l.id) || /^fx:sheet-window-/.test(l.id)) return null;
  const own = !/^fx:/.test(l.id) && (l.type === 'fill-extrusion' || l.type === 'symbol');
  if (!own && !aboveMask) return null;
  return l.type === 'line' ? 'within' : 'distance';
}
