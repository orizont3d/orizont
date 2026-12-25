// The cars' lanes.
import { describe, expect, it } from 'vitest';
import { acrossHeight, buildLanes, CAR_HALF, carLanes, laneAt } from './car-lanes';
import { ROAD_METRES } from '../three/roads';
import { carAt } from './cars';

const LAT0 = 46.77, LNG0 = 23.59, M_LAT = 110540, M_LNG = 111320 * Math.cos((LAT0 * Math.PI) / 180);
const toLocal = (lng: number, lat: number): [number, number] => [(lng - LNG0) * M_LNG, (lat - LAT0) * M_LAT];
const toLngLat = (x: number, y: number): [number, number] => [LNG0 + x / M_LNG, LAT0 + y / M_LAT];
// A street climbing 6 % eastwards and falling 4 % to the north across it (a bank), Cluj-Napoca's height.
const ground = (lng: number, lat: number) => { const [x, y] = toLocal(lng, lat); return 340 + 0.06 * x - 0.04 * y; };
// A curved street 400 m long (a quarter of a circle of 255 m radius), in lng / lat, a vertex every ~40 m.
const curve: [number, number][] = Array.from({ length: 11 }, (_, i) => { const a = (i / 10) * (Math.PI / 2); return toLngLat(255 * Math.sin(a), 255 * (1 - Math.cos(a))); });

const centreDist = (x: number, y: number) => {
  const pts = curve.map(([a, b]) => toLocal(a, b));
  let d = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], len = Math.hypot(bx - ax, by - ay);
    const u = Math.max(0, Math.min(len, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / len));
    d = Math.min(d, Math.hypot(x - ax - ((bx - ax) * u) / len, y - ay - ((by - ay) * u) / len));
  }
  return d;
};

describe('the cars only on the carriageway', () => {
  it('gives lanes to the classes that carry cars and none to service ways, tracks, paths, footways or cycleways', () => {
    for (const cls of ['service', 'track', 'path', 'footway', 'cycleway', 'pedestrian', 'rail', 'transit', 'ferry', 'primary_construction']) expect(carLanes(cls)).toEqual([]);
    for (const cls of ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor']) expect(carLanes(cls).length).toBeGreaterThan(0);
  });
  it('keeps every lane, the car body included, inside the carriageway; right-hand traffic on two-way streets, one way on one-way streets', () => {
    for (const cls of ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor']) for (const ow of [0, 1, -1]) {
      for (const l of carLanes(cls, ow)) expect(Math.abs(l.offset) + CAR_HALF.wid).toBeLessThanOrEqual(ROAD_METRES[cls] / 2 + 1e-9);
      const lanes = carLanes(cls, ow);
      if (ow === 0) {
        // Each direction right of its own way, never on the other side of the centre line.
        for (const l of lanes) expect(l.offset).toBeGreaterThan(0);
        expect(lanes.filter((l) => l.dir === 1).length).toBe(lanes.filter((l) => l.dir === -1).length);
      } else for (const l of lanes) expect(l.dir).toBe(ow);
    }
  });
  it('places the cars of a curved street within its carriageway (sampled along every lane)', () => {
    for (const cls of ['primary', 'secondary', 'minor']) for (const ow of [0, 1]) {
      const lanes = buildLanes([{ cls, oneway: ow, coords: curve }], toLocal, () => 0);
      let n = 0;
      for (const l of lanes) for (let i = 0; i < 40; i++) {
        const s = carAt(i, 10, l.length, 3.7, 9, 1, 1, 0);
        if (s === null) continue;
        const p = laneAt(l, s);
        expect(centreDist(p.x, p.y) + CAR_HALF.wid).toBeLessThanOrEqual(ROAD_METRES[cls] / 2 + 0.05);
        n++;
      }
      expect(n).toBeGreaterThan(30);
    }
    expect(buildLanes([{ cls: 'service', coords: curve }, { cls: 'path', coords: curve }, { cls: 'primary', brunnel: 'tunnel', coords: curve }], toLocal, () => 0)).toEqual([]);
  });
});

describe('the cars on the drawn road, not above it', () => {
  it('interpolates the ground across the street as the street surface does', () => {
    expect(acrossHeight(10, 12, 8, 0, 6)).toBe(10);
    expect(acrossHeight(10, 12, 8, 3, 6)).toBe(11);
    expect(acrossHeight(10, 12, 8, -6, 6)).toBe(8);
    expect(acrossHeight(10, 12, 8, -9, 6)).toBe(8);
  });
  it('puts the wheels on the road under every car of a sloping, banked street (within 5 cm), the lift included', () => {
    let worst = 0, firstPointWorst = 0;
    for (const lift of [0, 0.12]) {
      const lanes = buildLanes([{ cls: 'primary', coords: curve }], toLocal, ground, lift);
      for (const l of lanes) for (let s = 0; s <= l.length; s += 7.3) {
        const p = laneAt(l, s);
        const [lng, lat] = toLngLat(p.x, p.y);
        worst = Math.max(worst, Math.abs(p.z - (ground(lng, lat) + lift)));
        // What the lane's first point gave the whole lane before: metres off on this slope.
        firstPointWorst = Math.max(firstPointWorst, Math.abs(ground(curve[0][0], curve[0][1]) + lift - (ground(lng, lat) + lift)));
      }
    }
    expect(worst).toBeLessThan(0.05);
    expect(firstPointWorst).toBeGreaterThan(5);
  });
});
