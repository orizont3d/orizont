// The sense of the flood water along the river (core/flood-flow.ts), on a small fixture cut from a scratch run of the
// pipeline (a stretch of the Somesul Mic in the centre of Cluj-Napoca). The fixture's `expected` was worked out apart
// from this code.
import { describe, expect, it } from 'vitest';
import fx from './__fixtures__/flood-flow-somes.json';
import { ARROW_SPACING_M, UNCLEAR_DEG, arrowsAt, bearingOf, readFlow, readFlowRivers, reachesOf, sectorWord, summaryOf } from '@orizont3d/viewer/core/flood-flow';

const points = readFlow(fx.flow as never), lines = readFlowRivers(fx.rivers as never);
const reaches = reachesOf(lines, points);
const angle = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

describe('flood flow: reading the files', () => {
  it('reads the F100 points and leaves out what has no bearing or another scenario', () => {
    expect(points.length).toBe(fx.flow.features.length);
    expect(readFlow({ features: [{ geometry: { type: 'Point', coordinates: [23.5, 46.7] }, properties: { bearing_deg: 370, rp: 100 } }, { geometry: { type: 'Point', coordinates: [23.5, 46.7] }, properties: { rp: 100 } }, { geometry: { type: 'Point', coordinates: [23.5, 46.7] }, properties: { bearing_deg: 10, rp: 10 } }] })).toEqual([{ lng: 23.5, lat: 46.7, bearing: 10, magnitude: null }]);
    expect(readFlow(null)).toEqual([]);
    expect(readFlow({} as never)).toEqual([]);
  });
  it('reads the rivers as drawn: rivers only, nothing piped', () => {
    expect(lines.length).toBe(1);
    expect(lines[0]!.coords).toEqual(fx.rivers.features[0]!.geometry.coordinates);
    const f = (kind: string, hidden: number) => ({ geometry: { type: 'LineString', coordinates: [[23.5, 46.7], [23.6, 46.7]] }, properties: { id: 'w/1', kind, hidden } });
    expect(readFlowRivers({ features: [f('parau', 0), f('rau', 1), f('canal', 0)] })).toEqual([]);
  });
});

describe('flood flow: the sense per reach', () => {
  it('matches the fixture: the same reaches have an estimate, with the same angle', () => {
    const expected = fx.expected.filter((e) => e.sense !== null);
    expect(reaches.map((r) => r.index)).toEqual(expected.map((e) => e.i));
    reaches.forEach((r, i) => {
      expect(r.points).toBe(expected[i]!.points);
      expect(r.angleDeg).toBeCloseTo(expected[i]!.angle_deg!, 0);
    });
  });
  it('matches the fixture: the sense is the fixture\'s, or unclear when the estimate is nearly across the river', () => {
    const expected = fx.expected.filter((e) => e.sense !== null);
    reaches.forEach((r, i) => {
      const e = expected[i]!;
      expect(r.sense).toBe(Math.abs(e.angle_deg! - 90) <= UNCLEAR_DEG ? 'unclear' : e.sense);
    });
    const s = summaryOf(reaches);
    expect(s.withOsm).toBeGreaterThan(0);
    expect(s.unclear).toBeGreaterThan(0);
    expect(s.withOsm + s.against + s.unclear).toBe(s.reaches);
  });
  it('a reach with the sense of the river points downstream as OSM draws it (east, on this stretch); against it, the other way', () => {
    const first = reaches[0]!;
    expect(first.sense).toBe('with');
    expect(first.bearing).toBe(first.osmBearing);
    expect(sectorWord(first.bearing!, 'en')).toMatch(/east/);
    // the same points turned round: every clear reach flips, the unclear ones stay unclear
    const turned = reachesOf(lines, points.map((p) => ({ ...p, bearing: (p.bearing + 180) % 360 })));
    turned.forEach((r, i) => {
      const was = reaches[i]!;
      expect(r.sense).toBe(was.sense === 'unclear' ? 'unclear' : was.sense === 'with' ? 'against' : 'with');
      if (r.bearing !== null) expect(angle(r.bearing, was.bearing!)).toBeCloseTo(180, 6);
    });
  });
  it('a reach with no point near it has no estimate (null over wrong), and no points give no reaches', () => {
    expect(reaches.length).toBeLessThan(fx.expected.length);
    expect(reachesOf(lines, [])).toEqual([]);
    expect(reachesOf(lines, [{ lng: 24.5, lat: 47.5, bearing: 90, magnitude: null }])).toEqual([]);
  });
});

describe('flood flow: the arrows', () => {
  it('sit on the river line and point along it, in the reach\'s sense, never at the cell\'s own angle', () => {
    const arrows = arrowsAt(reaches, 0, true);
    expect(arrows.length).toBeGreaterThan(0);
    const clear = reaches.filter((r) => r.sense !== 'unclear');
    expect(arrows.length).toBeLessThanOrEqual(clear.length * Math.ceil(300 / ARROW_SPACING_M));
    const coords = lines[0]!.coords, kx = 111320 * Math.cos((46.77 * Math.PI) / 180), ky = 110574;
    for (const a of arrows) {
      // on a segment of the line, and along that segment (or its reverse when against)
      let best = Infinity, along = 0;
      for (let i = 1; i < coords.length; i++) {
        const ax = coords[i - 1]![0]! * kx, ay = coords[i - 1]![1]! * ky, bx = coords[i]![0]! * kx, by = coords[i]![1]! * ky, px = a.lng * kx, py = a.lat * ky;
        const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
        const d = Math.hypot(px - ax - t * dx, py - ay - t * dy);
        if (d < best) { best = d; along = bearingOf(dx, dy); }
      }
      expect(best).toBeLessThan(1);
      expect(angle(a.bearing, a.sense === 'with' ? along : (along + 180) % 360)).toBeLessThan(1);
    }
  });
  it('unclear reaches get no arrow', () => {
    const only = reaches.filter((r) => r.sense === 'unclear');
    expect(only.length).toBeGreaterThan(0);
    expect(arrowsAt(only, 0, true)).toEqual([]);
  });
  it('drift with time, and stay still under reduced motion', () => {
    const still0 = arrowsAt(reaches, 0, true);
    expect(arrowsAt(reaches, 3.7, true)).toEqual(still0);
    expect(arrowsAt(reaches, 1e6, true)).toEqual(still0);
    expect(arrowsAt(reaches, 3.7, false)).not.toEqual(still0);
    // a moving arrow goes the way it points: downstream of the estimate
    const r = reaches[0]!, a0 = arrowsAt([r], 0, false)[0]!, a1 = arrowsAt([r], 1, false)[0]!;
    const moved = bearingOf((a1.lng - a0.lng) * Math.cos((a0.lat * Math.PI) / 180), a1.lat - a0.lat);
    expect(angle(moved, r.bearing!)).toBeLessThan(45);
  });
});
