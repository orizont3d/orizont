import { describe, expect, it } from 'vitest';
import { MERCATOR_MAX_LAT, PROJECTIONS, ease, farShare, graticule, halfExtent, morphAt, morphCaption, morphExtent, morphLine, morphPoint, morphT, orthographic, outline, project, stagesOf, type MorphPlan, type Projection } from './projection-morph';

const FLAT = ['equirectangular', 'mercator', 'naturalEarth', 'equalEarth'] as const;
const CLUJ = [23.5899, 46.7697] as const;
const PLAN: MorphPlan = { stages: ['mercator', 'naturalEarth', 'equalEarth', 'orthographic'], lead: 1, tail: 1.2, moving: 0.6 };

describe('projection morph', () => {
  it('has the origin at the origin in every projection', () => {
    for (const p of PROJECTIONS) { const o = project(p, 0, 0); expect(o[0]).toBeCloseTo(0, 12); expect(o[1]).toBeCloseTo(0, 12); }
  });
  it('keeps the equator the same length: x at lat 0 is lambda in every flat one', () => {
    for (const p of FLAT) expect(project(p, 180, 0)[0]).toBeCloseTo(Math.PI, 12);
  });
  it('Natural Earth: its own shape kept (pole at 1.42235 of an equator of 0.8707, known values), scaled as a whole', () => {
    const [x, y] = project('naturalEarth', 180, 90);
    expect(y * 0.8707).toBeCloseTo(1.42235, 3);
    expect(x).toBeLessThan(Math.PI * 0.6);
    // width to height of the whole map, about 1.92 (the published shape)
    expect(halfExtent('naturalEarth')[0] / halfExtent('naturalEarth')[1]).toBeCloseTo((Math.PI * 0.8707) / 1.42235, 2);
  });
  it('Equal Earth: known values (d3-geo equalEarthRaw at 90 degrees: y 1.3173) and equal areas', () => {
    const k = (Math.sqrt(3) / 2) * 1.340264;
    expect(project('equalEarth', 0, 90)[1] / k).toBeCloseTo(1.3173, 3);
    // equal-area: the strip between two parallels has the sphere's own area times one constant, at any latitude
    const strip = (lat0: number, lat1: number) => {
      let a = 0;
      for (let i = 0; i < 200; i++) { const lat = lat0 + ((lat1 - lat0) * i) / 200, next = lat0 + ((lat1 - lat0) * (i + 1)) / 200; a += (project('equalEarth', 180, lat)[0] + project('equalEarth', 180, next)[0]) * (project('equalEarth', 0, next)[1] - project('equalEarth', 0, lat)[1]); }
      return a / (2 * Math.PI * (Math.sin((lat1 * Math.PI) / 180) - Math.sin((lat0 * Math.PI) / 180)));
    };
    expect(strip(0, 10)).toBeCloseTo(strip(60, 70), 3);
    expect(strip(0, 10)).toBeCloseTo(strip(80, 90), 3);
  });
  it('Natural Earth and Equal Earth: the same as d3-geo 3.1.1 on five points', () => {
    const D3: [[number, number], [number, number], [number, number]][] = [
      [[0, 0], [0, 0], [0, 0]],
      [[45, 45], [0.6159968889964582, 0.7930513944125289], [0.5799272495514918, 0.8602310855220102]],
      [[-120, -60], [-1.4933510236531362, -1.0445702651848194], [-1.3593733917143729, -1.0883008355053194]],
      [[180, 85], [1.7112822416381575, 1.391943075000852], [1.6208911434459983, 1.3099478794260733]],
      [[23.5899, 46.7697], [0.3199175564530615, 0.8236602245701726], [0.3000837751384559, 0.889535856789479]],
    ];
    const NE = 0.8707, EE = (Math.sqrt(3) / 2) * 1.340264; // each map is scaled as a whole to an equator 2 pi long
    for (const [[l, p], ne, ee] of D3) {
      const a = project('naturalEarth', l, p), b = project('equalEarth', l, p);
      expect(a[0] * NE).toBeCloseTo(ne[0], 9); expect(a[1] * NE).toBeCloseTo(ne[1], 9);
      expect(b[0] / EE).toBeCloseTo(ee[0], 9); expect(b[1] / EE).toBeCloseTo(ee[1], 9);
    }
  });
  it('the equator is equally long on the four flat maps (2 pi, end to end)', () => {
    for (const p of FLAT) expect(project(p, 180, 0)[0] - project(p, -180, 0)[0]).toBeCloseTo(2 * Math.PI, 12);
  });
  it('Mercator: known value at 60 degrees and a clamp at the pole', () => {
    expect(project('mercator', 0, 60)[1]).toBeCloseTo(Math.log(Math.tan(Math.PI / 4 + Math.PI / 6)), 12);
    expect(Number.isFinite(project('mercator', 0, 90)[1])).toBe(true);
    expect(project('mercator', 0, 90)[1]).toBeCloseTo(project('mercator', 0, MERCATOR_MAX_LAT)[1], 12);
    expect(halfExtent('mercator')[1]).toBeCloseTo(Math.PI, 4); // the web square
  });
  it('symmetric about the equator and the central meridian', () => {
    for (const p of FLAT) { const a = project(p, 40, 50), b = project(p, -40, -50); expect(a[0]).toBeCloseTo(-b[0], 12); expect(a[1]).toBeCloseTo(-b[1], 12); }
  });
  it('the globe: the centre in the middle, the near side inside the disc, the far side held on the limb', () => {
    const c = orthographic(CLUJ[0], CLUJ[1], CLUJ);
    expect(c.x).toBeCloseTo(0, 12); expect(c.y).toBeCloseTo(0, 12); expect(c.near).toBe(true);
    for (let lng = -180; lng <= 180; lng += 7) for (let lat = -90; lat <= 90; lat += 5) {
      const o = orthographic(lng, lat, CLUJ), r = Math.hypot(o.x, o.y);
      expect(Number.isFinite(r)).toBe(true);
      expect(r).toBeLessThanOrEqual(1 + 1e-12);
      if (!o.near) expect(r).toBeCloseTo(1, 12);
      // a near point is a point of the unit sphere: x, y and the depth towards the eye make a unit vector
      else { const R = Math.PI / 180, z = Math.sin(CLUJ[1] * R) * Math.sin(lat * R) + Math.cos(CLUJ[1] * R) * Math.cos(lat * R) * Math.cos((lng - CLUJ[0]) * R); expect(o.x * o.x + o.y * o.y + z * z).toBeCloseTo(1, 12); }
    }
    const anti = orthographic(CLUJ[0] - 180, -CLUJ[1], CLUJ);
    expect(anti.near).toBe(false); expect(Math.hypot(anti.x, anti.y)).toBeCloseTo(1, 12);
  });
  it('the morph starts at the first projection and ends at the second', () => {
    expect(morphPoint('mercator', 'naturalEarth', 23.59, 46.77, 0)).toEqual(project('mercator', 23.59, 46.77));
    const e = morphPoint('mercator', 'naturalEarth', 23.59, 46.77, 1), n = project('naturalEarth', 23.59, 46.77);
    expect(e[0]).toBeCloseTo(n[0], 12); expect(e[1]).toBeCloseTo(n[1], 12);
  });
  it('every point of every morph is finite and inside the blended map box, at every t', () => {
    const all = PROJECTIONS as readonly Projection[];
    let bad = '';
    for (const a of all) for (const b of all) for (const t of [0, 0.13, 0.5, 0.87, 1]) {
      const [w, h] = morphExtent(a, b, t, CLUJ);
      for (let lng = -180; lng <= 180; lng += 12) for (let lat = -90; lat <= 90; lat += 9) {
        const [x, y] = morphPoint(a, b, lng, lat, t, CLUJ);
        if (!(Number.isFinite(x) && Number.isFinite(y))) bad ||= `${a} > ${b} at ${t}: ${lng}, ${lat} not finite`;
        else if (Math.abs(x) > w + 1e-9 || Math.abs(y) > h + 1e-9) bad ||= `${a} > ${b} at ${t}: ${lng}, ${lat} outside the box`;
      }
    }
    expect(bad).toBe('');
  });
  it('the graticule stays closed: the map edge is one closed ring in every morph, and each parallel is a ring on the globe', () => {
    const ring = outline();
    expect(ring[0]).toEqual(ring[ring.length - 1]);
    for (const t of [0, 0.4, 1]) { const m = morphLine(ring, 'equalEarth', 'orthographic', t, CLUJ); expect(m[0][0]).toBeCloseTo(m[m.length - 1][0], 12); expect(m[0][1]).toBeCloseTo(m[m.length - 1][1], 12); }
    for (const par of graticule(15).parallels) { const m = morphLine(par, 'orthographic', 'orthographic', 0, CLUJ); expect(m[0][0]).toBeCloseTo(m[m.length - 1][0], 9); expect(m[0][1]).toBeCloseTo(m[m.length - 1][1], 9); }
    // a line never tears while it moves: neighbours 3 degrees apart stay near each other at every t of a flat morph
    for (const t of [0, 0.3, 0.7, 1]) for (const line of [...graticule(15).parallels, ...graticule(15).meridians]) {
      const m = morphLine(line, 'mercator', 'equalEarth', t);
      for (let i = 1; i < m.length; i++) expect(Math.hypot(m[i][0] - m[i - 1][0], m[i][1] - m[i - 1][1])).toBeLessThan(0.7);
    }
  });
  it('the far side is not drawn on the finished globe and all there on a flat map', () => {
    expect(farShare('equalEarth', 'orthographic', 1)).toBe(0); expect(farShare('equalEarth', 'orthographic', 0)).toBe(1);
    expect(farShare('orthographic', 'mercator', 0)).toBe(0); expect(farShare('mercator', 'naturalEarth', 0.5)).toBe(1);
  });
  it('eases and clamps', () => { expect(ease(-1)).toBe(0); expect(ease(2)).toBe(1); expect(ease(0.5)).toBe(0.5); });
  it('does not animate under reduced motion', () => {
    expect(morphT(1, [0, 4], true)).toBe(0); expect(morphT(2, [0, 4], true)).toBe(1);
    expect(morphT(1, [0, 4], false)).toBeCloseTo(0.25, 12);
  });
  it('the plan on the clock: a still first, each change after the last, held on arrival; the same second gives the same state', () => {
    const d = 15;
    expect(morphAt(0, d, PLAN, false)).toEqual({ a: 'mercator', b: 'naturalEarth', t: 0, stage: 0, burst: -1 });
    expect(morphAt(0.99, d, PLAN, false)!.t).toBe(0);
    const each = (d - 1 - 1.2) / 3;
    expect(morphAt(1 + each * 0.3, d, PLAN, false)!.t).toBeCloseTo(0.5, 9);
    expect(morphAt(1 + each * 0.8, d, PLAN, false)).toEqual({ a: 'mercator', b: 'naturalEarth', t: 1, stage: 1, burst: -1 });
    expect(morphAt(1 + each * 1.3, d, PLAN, false)!.a).toBe('naturalEarth');
    expect(morphAt(d, d, PLAN, false)).toEqual({ a: 'equalEarth', b: 'orthographic', t: 1, stage: 3, burst: -1 });
    expect(morphAt(99, d, PLAN, false)).toEqual({ a: 'equalEarth', b: 'orthographic', t: 1, stage: 3, burst: -1 });
    let prev = -1;
    for (let s = 0; s <= d; s += 0.05) { const st = morphAt(s, d, PLAN, false)!; const at = PLAN.stages.indexOf(st.a) + st.t; expect(at).toBeGreaterThanOrEqual(prev - 1e-12); prev = at; expect(st).toEqual(morphAt(s, d, PLAN, false)); }
    for (let s = 0; s <= d; s += 0.05) expect([0, 1]).toContain(morphAt(s, d, PLAN, true)!.t); // reduced motion: stills only
    expect(Number.isFinite(morphAt(NaN, d, PLAN, false)!.t)).toBe(true);
    expect(morphAt(3, 0, PLAN, false)!.t).toBe(0); // a step with no room: the first map, still
  });
  it('reads the stages from a list and drops what it does not know', () => {
    expect(stagesOf('mercator, naturalEarth,equalEarth,orthographic')).toEqual(PLAN.stages);
    expect(stagesOf('mercator,winkel')).toEqual(['mercator']);
  });
  it('builds a graticule without the poles as parallels and morphs a line point by point', () => {
    const g = graticule(30);
    expect(g.meridians).toHaveLength(13); expect(g.parallels).toHaveLength(5);
    const m = morphLine(g.parallels[0], 'equirectangular', 'naturalEarth', 1);
    expect(m).toHaveLength(g.parallels[0].length);
  });
  it('has a caption in both languages', () => {
    expect(morphCaption('mercator', 'naturalEarth', 'en')).toContain('decorative');
    expect(morphCaption('mercator', 'naturalEarth', 'ro')).toContain('decorativ');
  });
});
