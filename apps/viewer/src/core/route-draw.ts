// The route ribbon drawing itself. The line's pieces as the transit tiles have them (both directions, cut at the
// tiles' edges) are cut into short bits, each measured on the camera's spine (core/along.ts): `m0` / `m1` the share
// of the spine where the bit starts and ends, `m` its middle (the colour runs pink to orange along the journey, not
// along each piece). The head's progress k then only filters the bits: drawn up to k, faint ahead, a soft head over
// the last `head` metres; no geometry is rebuilt frame by frame, so the export and Play draw the same. Pure;
// map/transit-ribbon.ts and the tests read it.
import type { Feature, LineString, Point } from 'geojson';
import { pointOn, type Spine } from './along';

type Pt = [number, number];
const M = 111320;

/** The share of the spine (0..1) nearest to p. */
export function shareOn(s: Spine, p: Pt): number {
  const k = Math.cos((p[1] * Math.PI) / 180);
  let best = Infinity, along = 0;
  for (let i = 1; i < s.pts.length; i++) {
    const a = s.pts[i - 1], b = s.pts[i];
    const ax = (a[0] - p[0]) * k * M, ay = (a[1] - p[1]) * M, dx = (b[0] - a[0]) * k * M, dy = (b[1] - a[1]) * M;
    const len2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
    const d = Math.hypot(ax + dx * t, ay + dy * t);
    if (d < best) { best = d; along = s.cum[i - 1] + (s.cum[i] - s.cum[i - 1]) * t; }
  }
  return s.length > 0 ? Math.min(1, Math.max(0, along / s.length)) : 0;
}

/** The farthest any vertex of the pieces lies from the spine, in metres (a line drawn by hand far off the route). */
export function offSpine(s: Spine, lines: Pt[][]): number {
  let worst = 0;
  for (const l of lines) for (const p of l) {
    const q = pointOn(s, shareOn(s, p) * s.length), k = Math.cos((p[1] * Math.PI) / 180);
    worst = Math.max(worst, Math.hypot((q[0] - p[0]) * k * M, (q[1] - p[1]) * M));
  }
  return worst;
}

/** The pieces cut into bits of at most `step` metres, each with its shares on the spine; and a point at every bit's
 *  end (the head's glow is the one at k). */
export function drawBits(s: Spine, lines: Pt[][], step = 20): { bits: Feature<LineString>[]; heads: Feature<Point>[] } {
  const bits: Feature<LineString>[] = [], heads: Feature<Point>[] = [];
  for (const l of lines) {
    for (let i = 1; i < l.length; i++) {
      const a = l[i - 1], b = l[i], k = Math.cos((a[1] * Math.PI) / 180);
      const n = Math.max(1, Math.ceil(Math.hypot((b[0] - a[0]) * k * M, (b[1] - a[1]) * M) / step));
      let p = a, sp = shareOn(s, a);
      for (let j = 1; j <= n; j++) {
        const q: Pt = [a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n], sq = shareOn(s, q);
        const m0 = Math.min(sp, sq), m1 = Math.max(sp, sq);
        bits.push({ type: 'Feature', properties: { m0, m1, m: (m0 + m1) / 2 }, geometry: { type: 'LineString', coordinates: [p, q] } });
        heads.push({ type: 'Feature', properties: { m: m1 }, geometry: { type: 'Point', coordinates: sq >= sp ? q : p } });
        p = q; sp = sq;
      }
    }
  }
  return { bits, heads };
}

/** The filters at the head's progress k (null: the whole ribbon, nothing ahead, no head): the bits drawn, the bits
 *  ahead, the soft head (the last `head` metres drawn) and the glow at the head (the bit ends within a bit's length). */
export function drawFilters(k: number | null, headShare: number, bitShare: number) {
  const m0 = ['get', 'm0'], m1 = ['get', 'm1'], m = ['get', 'm'];
  if (k === null) return { done: ['boolean', true], ahead: ['boolean', false], head: ['boolean', false], dot: ['boolean', false] };
  return {
    done: ['<=', m0, k],
    ahead: ['>', m0, k],
    head: ['all', ['<=', m0, k], ['>', m1, k - headShare]],
    dot: k > 0 ? ['all', ['<=', m, k], ['>', m, k - 1.5 * bitShare]] : ['boolean', false],
  };
}

/** The share of the ribbon drawn at k: the bits' length up to k over the whole (a check for the tests). */
export function drawnShare(bits: Feature<LineString>[], k: number | null): number {
  let all = 0, done = 0;
  for (const f of bits) {
    const [a, b] = f.geometry.coordinates, c = Math.cos((a[1] * Math.PI) / 180), len = Math.hypot((b[0] - a[0]) * c * M, (b[1] - a[1]) * M);
    all += len;
    if (k === null || (f.properties!.m0 as number) <= k) done += len;
  }
  return all ? done / all : 0;
}
