import { describe, expect, it } from 'vitest';
import { blendOnFrame, reliefAt, reliefMesh, reliefPositions } from './relief-mesh';
import { MERCATOR_MAX_LAT, PROJECTIONS, PERIOD_Y, ease, globePoint, isGlobe, project, withPoleLadder, type Projection } from '@orizont3d/core/projection-morph';
import { morphLayout, screenOf, PROJECTION_MORPH } from '../ui/clip-overlay/projection-morph-draw';
import land from './world-land-110m.json';

const CAM = [23.5899, 46.7697, 1.95, 0, 0];
const L = morphLayout(1920, 1080, '16x9', PROJECTION_MORPH, undefined, undefined, CAM);
// the land's vertices exactly as the morph draws them (its closing edges with the pole ladder)
const COAST = (land as { polygons: number[][][] }).polygons.flatMap((rings) => rings.map(withPoleLadder));
const FLAT = PROJECTIONS.filter((p) => !isGlobe(p));

/** The largest distance (px on the frame) between where the mesh puts a coast vertex and where the morph's line code puts it. */
function worst(a: Projection, b: Projection, t: number): { px: number; n: number } {
  const k = ease(t), pa = reliefPositions(a, L.globe.view), pb = reliefPositions(b, L.globe.view), sa = screenOf(a, L), sb = screenOf(b, L);
  const own = (p: Projection, lng: number, lat: number) => { if (isGlobe(p)) { const o = globePoint(p, lng, lat, L.globe.view); return o.near ? [o.x, o.y] : null; } return project(p, lng, lat); };
  let px = 0, n = 0;
  for (const ring of COAST) for (let i = 0; i < ring.length; i += 2) {
    const lng = ring[i], lat = ring[i + 1], qa = reliefAt(pa, lng, lat)!, qb = reliefAt(pb, lng, lat)!, oa = own(a, lng, lat), ob = own(b, lng, lat);
    if (!oa || !ob || qa.far || qb.far) continue; // the far side is not drawn on the globe; the limb's own triangles end on the limb
    const mesh = blendOnFrame(qa.x, qa.y, qb.x, qb.y, sa, sb, k), line = blendOnFrame(oa[0], oa[1], ob[0], ob[1], sa, sb, k);
    px = Math.max(px, Math.hypot(mesh[0] - line[0], mesh[1] - line[1])); n++;
  }
  return { px, n };
}

describe('the relief mesh under the projection morph', () => {
  it('is a net of about seventy thousand vertices, finer near the poles, the equator twice, with the world as its texture', () => {
    const m = reliefMesh();
    expect(m.cols).toBe(361);
    expect(m.cols * m.rows).toBeGreaterThan(60000); expect(m.cols * m.rows).toBeLessThan(80000);
    expect(m.lats[0]).toBe(-90); expect(m.lats[m.rows - 1]).toBe(90);
    expect(m.lats[m.equator]).toBe(0); expect(m.lats[m.equator + 1]).toBe(0);
    for (let r = 1; r < m.rows; r++) expect(m.lats[r]).toBeGreaterThanOrEqual(m.lats[r - 1]);
    // finer than a degree past 88 degrees, and a row on Web Mercator's last parallel
    expect([...m.lats].filter((l) => l > 88).length).toBeGreaterThan(6);
    expect([...m.lats]).toContain(MERCATOR_MAX_LAT); // MapLibre's own 85.051129 (core/globe-camera.ts)
    // the texture: u 0..1 west to east, v 0 at the north pole, 1 at the south
    expect(m.uv[0]).toBe(0); expect(m.uv[1]).toBe(1);
    const last = m.cols * m.rows - 1; expect(m.uv[2 * last]).toBe(1); expect(m.uv[2 * last + 1]).toBe(0);
    expect(m.index.length).toBe((m.cols - 1) * (m.rows - 2) * 6);
    expect(reliefMesh()).toBe(m);
  });

  it('puts the coast where the morph puts its land: under 1 px at 1080 in Mercator, Mollweide and Equal Earth', () => {
    for (const p of ['mercator', 'mollweide', 'equalEarth'] as Projection[]) { const w = worst(p, p, 0); expect(w.n, p).toBeGreaterThan(5000); expect(w.px, p).toBeLessThan(1); }
  });
  it('and in every other flat projection of the clip', () => {
    for (const p of FLAT) {
      if (PERIOD_Y[p]) continue; // Cassini's lines go on past its cut by a period; checked below, a period apart
      expect(worst(p, p, 0).px, p).toBeLessThan(1);
    }
    const pos = reliefPositions('cassini'), s = screenOf('cassini', L), period = PERIOD_Y.cassini!;
    let px = 0;
    for (const ring of COAST) for (let i = 0; i < ring.length; i += 2) {
      const q = reliefAt(pos, ring[i], ring[i + 1])!, o = project('cassini', ring[i], ring[i + 1]), dy = Math.abs(q.y - o[1]);
      px = Math.max(px, Math.hypot(q.x - o[0], Math.min(dy, Math.abs(dy - period))) * s.s);
    }
    expect(px).toBeLessThan(1);
  });
  it('on the perspective globe (the map camera\'s own view), the near side under 1 px', () => {
    const w = worst('perspective', 'perspective', 0);
    expect(w.n).toBeGreaterThan(1500); expect(w.px).toBeLessThan(1);
    expect(worst('orthographic', 'orthographic', 0).px).toBeLessThan(1);
  });
  it('and between two maps, half-way through a morph (a flat pair, and Equal Earth into the globe)', () => {
    expect(worst('mercator', 'naturalEarth', 0.5).px).toBeLessThan(1);
    expect(worst('naturalEarth', 'equalEarth', 0.37).px).toBeLessThan(1);
    expect(worst('equalEarth', 'perspective', 0.5).px).toBeLessThan(1);
  });

  it('has no triangle stretched across a cut: the 180 meridian and Cassini\'s equator', () => {
    const m = reliefMesh();
    for (const p of FLAT) {
      const pos = reliefPositions(p);
      let longest = 0;
      for (let i = 0; i < m.index.length; i += 3) for (let e = 0; e < 3; e++) { const u = m.index[i + e], v = m.index[i + ((e + 1) % 3)]; longest = Math.max(longest, Math.hypot(pos[3 * u] - pos[3 * v], pos[3 * u + 1] - pos[3 * v + 1])); }
      // map units (the equator is 2 pi long): a cell is a few hundredths; a cut would be a jump of pi or more. Cassini's
      // two edge points (90 E and 90 W on the equator are a whole edge of its map) fan out over a quarter of the strip.
      expect(longest, p).toBeLessThan(p === 'cassini' ? Math.PI / 2 + 0.05 : 0.3);
    }
    // the two ends of the net are the same meridian, on the map's two edges
    const eq = reliefPositions('equirectangular'), row = m.equator + 5;
    expect(eq[3 * (row * m.cols)]).toBeCloseTo(-Math.PI, 6); expect(eq[3 * (row * m.cols + m.cols - 1)]).toBeCloseTo(Math.PI, 6);
    // Cassini: the far half of the equator on the strip's two ends, each copy on its own
    const ca = reliefPositions('cassini'), far = 10; // 170 W
    expect(ca[3 * (m.equator * m.cols + far) + 1]).toBeCloseTo(-Math.PI, 5); expect(ca[3 * ((m.equator + 1) * m.cols + far) + 1]).toBeCloseTo(Math.PI, 5);
  });

  it('holds the far side on the limb and marks it; the finished globe draws only what the eye sees', () => {
    const m = reliefMesh(), view = L.globe.view, pos = reliefPositions('perspective', view), limb = Math.sqrt((view[2]! - 1) / (view[2]! + 1));
    let far = 0;
    for (let i = 0; i < m.cols * m.rows; i++) {
      const r = Math.hypot(pos[3 * i], pos[3 * i + 1]);
      expect(r).toBeLessThanOrEqual(limb + 1e-5);
      if (pos[3 * i + 2]) { far++; expect(r).toBeCloseTo(limb, 5); }
    }
    expect(far).toBeGreaterThan(m.cols * m.rows * 0.5); // the eye sees less than half the sphere
    expect(reliefAt(pos, view[0], view[1])).toMatchObject({ far: 0 });
    expect(reliefAt(pos, view[0] - 180, -view[1])!.far).toBe(1);
    for (const p of FLAT.slice(0, 3)) { const flat = reliefPositions(p); for (let i = 2; i < flat.length; i += 3 * 97) expect(flat[i]).toBe(0); }
  });

  it('is pure: the same projection and view give the same numbers, all finite', () => {
    for (const p of PROJECTIONS) {
      const a = reliefPositions(p, L.globe.view), b = reliefPositions(p, L.globe.view);
      expect(a.length).toBe(reliefMesh().cols * reliefMesh().rows * 3);
      let same = true, finite = true;
      for (let i = 0; i < a.length; i++) { if (a[i] !== b[i]) same = false; if (!Number.isFinite(a[i])) finite = false; }
      expect(same, p).toBe(true); expect(finite, p).toBe(true);
    }
    expect(reliefAt(reliefPositions('mercator'), 181, 0)).toBeNull();
    expect(reliefAt(reliefPositions('mercator'), NaN, 0)).toBeNull();
  });
});
