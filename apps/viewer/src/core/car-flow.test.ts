// The cars drive on through the merged lane graph; none appears or vanishes inside the view.
import { describe, expect, it } from 'vitest';
import { buildLaneGraph, laneAt, mergeRoads, type CarRoad } from './car-lanes';
import { CarFlow, carPose } from './car-flow';
import { carsBefore } from './cars';

const LNG = 23.54, LAT = 46.758, KX = 111320 * Math.cos((LAT * Math.PI) / 180), KY = 111320;
const toLocal = (lng: number, lat: number): [number, number] => [(lng - LNG) * KX, (lat - LAT) * KY];
const ll = (x: number, y: number): [number, number] => [LNG + x / KX, LAT + y / KY];
// A 3 x 3 grid of two-way streets 200 m apart over 1.2 km; one street comes in two tile pieces that overlap.
function grid(): CarRoad[] {
  const roads: CarRoad[] = [];
  for (const k of [-200, 0, 200]) {
    const pts = (f: (v: number) => [number, number]) => Array.from({ length: 13 }, (_, i) => f(-600 + i * 100));
    if (k === 0) {
      const all = pts((v) => ll(v, 0));
      roads.push({ cls: 'primary', coords: all.slice(0, 8) }, { cls: 'primary', coords: all.slice(6) });
    } else roads.push({ cls: 'secondary', coords: pts((v) => ll(v, k)) });
    roads.push({ cls: 'tertiary', coords: pts((v) => ll(k, v)) });
  }
  return roads;
}
const opts = { slot: 18, pace: 1, speed: 9, share: 0.5, real: true };
const view = { x0: -250, x1: 250, y0: -250, y1: 250 };
const inside = (x: number, y: number, m = 20) => x > view.x0 + m && x < view.x1 - m && y > view.y0 + m && y < view.y1 - m;

describe('car flow on the merged lane graph', () => {
  it('merges the overlapping tile pieces into one street', () => {
    const e = mergeRoads(grid()).filter((r) => r.cls === 'primary');
    // The primary's 1200 m, each stretch once (the overlap kept once), no stub.
    const len = e.reduce((a, r) => a + r.coords.slice(1).reduce((b, c, i) => { const p = toLocal(...r.coords[i]), q = toLocal(...c); return b + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0), 0);
    expect(len).toBeCloseTo(1200, 0);
  });

  it('no car appears or vanishes inside the view over 10 s at 30 fps; positions run on', () => {
    const lanes = buildLaneGraph(grid(), toLocal, () => 0);
    const f = new CarFlow(opts);
    f.setGraph(lanes);
    let prev = new Map<number, { x: number; y: number }>();
    let lanePrev = new Map<number, number>();
    for (let k = 0; k <= 300; k++) {
      const now = new Map<number, { x: number; y: number }>(), lane = new Map<number, number>();
      for (const c of f.step(100 + k / 30)) { const p = laneAt(f.lanes[c.lane], c.s); now.set(c.id, p); lane.set(c.id, c.lane); }
      if (k > 0) {
        for (const [id, p] of now) if (!prev.has(id)) expect(inside(p.x, p.y)).toBe(false);
        for (const [id, p] of prev) if (!now.has(id)) expect(inside(p.x, p.y)).toBe(false);
        for (const [id, p] of now) { const q = prev.get(id); if (q && lane.get(id) === lanePrev.get(id)) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeLessThan(9 / 30 + 0.01); } // along a lane it runs on (the turns: below)
      }
      prev = now; lanePrev = lane;
    }
    expect(prev.size).toBeGreaterThan(20);
  });

  it('through the nodes a car changes lanes on a curve: under 0.5 m sideways per frame at 30 fps', () => {
    const lanes = buildLaneGraph(grid(), toLocal, () => 0);
    const f = new CarFlow(opts);
    f.setGraph(lanes);
    let prev = new Map<number, { x: number; y: number; hx: number; hy: number; lane: number }>();
    let turns = 0, worst = 0;
    for (let k = 0; k <= 300; k++) {
      const now = new Map<number, { x: number; y: number; hx: number; hy: number; lane: number }>();
      for (const c of f.step(100 + k / 30)) now.set(c.id, { ...carPose(f.lanes, c), lane: c.lane });
      for (const [id, p] of now) {
        const q = prev.get(id);
        if (!q) continue;
        if (q.lane !== p.lane) turns++;
        const dx = p.x - q.x, dy = p.y - q.y;
        const side = Math.abs(dx * -q.hy + dy * q.hx);
        worst = Math.max(worst, side);
        expect(Math.hypot(dx, dy)).toBeLessThan(9 / 30 + 0.2);
      }
      prev = now;
    }
    expect(turns).toBeGreaterThan(10);
    expect(worst).toBeLessThan(0.5);
  });

  it('a car at a lane end continues on a next lane, not back the way it came', () => {
    const lanes = buildLaneGraph(grid(), toLocal, () => 0);
    const f = new CarFlow(opts);
    f.setGraph(lanes);
    const before = new Map(f.step(0).map((c) => [c.id, c.lane]));
    let moved = 0;
    for (const c of f.step(5)) {
      const was = before.get(c.id);
      if (was === undefined || was === c.lane || c.hops !== 1) continue;
      expect(lanes[was].next).toContain(c.lane);
      const [a, b] = lanes[was].key!.split('@')[0].split('>'), [a2, b2] = lanes[c.lane].key!.split('@')[0].split('>');
      expect(a2).toBe(b);
      expect(b2 !== a || lanes[was].next!.every((j) => lanes[j].key!.startsWith(`${b}>${a}@`))).toBe(true); // no U turn but at a dead end
      moved++;
    }
    expect(moved).toBeGreaterThan(3);
  });

  it('adding a lane does not move the existing cars', () => {
    const roads = grid();
    const f = new CarFlow(opts);
    f.setGraph(buildLaneGraph(roads, toLocal, () => 0));
    f.step(10);
    const was = new Map(f.step(11).map((c) => [c.id, laneAt(f.lanes[c.lane], c.s)]));
    const more = [...roads, { cls: 'minor', coords: [ll(600, 600), ll(800, 700)] } as CarRoad];
    f.setGraph(buildLaneGraph(more, toLocal, () => 0), () => true);
    for (const c of f.step(11)) {
      const q = was.get(c.id);
      if (!q) continue;
      const p = laneAt(f.lanes[c.lane], c.s);
      expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeLessThan(1e-6);
    }
  });

  it('puts the cars over the road names, under the other labels', () => {
    const layers = [{ id: 'road', type: 'line' }, { id: 'road-name', type: 'symbol', 'source-layer': 'transportation_name' }, { id: 'shield', type: 'symbol', 'source-layer': 'transportation_name' }, { id: 'place', type: 'symbol', 'source-layer': 'place' }];
    expect(carsBefore(layers, 'road-name')).toBe('place');
    expect(carsBefore(layers.filter((l) => l.id !== 'road-name' && l.id !== 'shield'), 'place')).toBe('place');
  });
});
