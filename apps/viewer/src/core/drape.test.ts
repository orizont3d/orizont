import { describe, expect, it } from 'vitest';
import { along, bridgeProfile, chordGround, drapeHeights, roadHeights, subdivide, terrainKey, thinLayerType } from './drape';
import { buildLaneGraph } from './car-lanes';
import { DRAPE_FLAG } from './drape-flag';

// A valley: the ground 340 m on the banks (|x| >= 40), 330 m at the river (x = 0), linear between.
const valley = (x: number) => 330 + Math.min(10, Math.abs(x) / 4);

describe('drape', () => {
  it('the terrain key changes with the exaggeration, flat without terrain', () => {
    expect(terrainKey(null)).toBe('flat');
    expect(terrainKey({ source: 'dem', exaggeration: 1 })).not.toBe(terrainKey({ source: 'dem', exaggeration: 1.5 }));
    expect(terrainKey({ source: 'dem' })).toBe('dem:1');
  });

  it('thin extrusions are fills on the terrain (draped), extrusions without it', () => {
    expect(thinLayerType(true)).toBe('fill');
    expect(thinLayerType(false)).toBe('fill-extrusion');
  });

  it('a bridge runs between the ground at its ends, not down into the valley', () => {
    const pts: [number, number][] = [[-50, 0], [0, 0], [50, 0]];
    const z = bridgeProfile(pts, valley(-50), valley(50), 1.5)!;
    expect(z).toEqual([341.5, 341.5, 341.5]);
    // over the river the deck stands above the ground, never on it
    expect(z[1]).toBeGreaterThan(valley(0) + 10);
  });

  it('a bridge between ends at two heights slopes evenly by the distance along it', () => {
    const pts: [number, number][] = [[0, 0], [30, 0], [100, 0]];
    expect(along(pts)).toEqual([0, 30, 100]);
    const z = bridgeProfile(pts, 300, 310)!;
    expect(z[0]).toBe(300); expect(z[1]).toBeCloseTo(303); expect(z[2]).toBe(310);
  });

  it('the exaggeration scales the ends (from queryTerrainElevation), the lift stays in metres', () => {
    const pts: [number, number][] = [[-50, 0], [50, 0]];
    const k = 2;
    const z1 = bridgeProfile(pts, valley(-50), valley(50), 1.5)!, z2 = bridgeProfile(pts, k * valley(-50), k * valley(50), 1.5)!;
    expect(z2[0] - 1.5).toBeCloseTo(k * (z1[0] - 1.5));
  });

  it('a bridge whose end has no ground yet is not placed (null over wrong)', () => {
    expect(bridgeProfile([[0, 0], [1, 0]], null, 300)).toBeNull();
    expect(bridgeProfile([[0, 0], [1, 0]], 300, NaN)).toBeNull();
  });

  it('road heights: on the ground per vertex, a bridge between its ends, a tunnel not at all', () => {
    const pts: [number, number][] = [[-50, 0], [0, 0], [50, 0]];
    const g = (x: number) => valley(x);
    expect(roadHeights(pts, pts, null, g)).toEqual([340, 330, 340]);
    expect(roadHeights(pts, pts, 'bridge', g)).toEqual([340, 340, 340]);
    expect(roadHeights(pts, pts, 'tunnel', g)).toBeNull();
    // the bridge's ends unknown: per vertex with the fallback, as before
    expect(roadHeights(pts, pts, 'bridge', (x) => (x === 0 ? 330 : null), 7)).toEqual([7, 330, 7]);
  });

  it('subdivide cuts a big triangle until no edge is longer than asked, keeping its area', () => {
    const tri = [0, 0, 100, 0, 0, 100];
    const out = subdivide(tri, 10);
    let area = 0, longest = 0;
    for (let i = 0; i < out.length; i += 6) {
      const [ax, ay, bx, by, cx, cy] = out.slice(i, i + 6);
      area += Math.abs((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2;
      longest = Math.max(longest, Math.hypot(bx - ax, by - ay), Math.hypot(cx - bx, cy - by), Math.hypot(ax - cx, ay - cy));
    }
    expect(area).toBeCloseTo(5000);
    expect(longest).toBeLessThanOrEqual(10);
    expect(subdivide(tri, 1000)).toEqual(tri);
    expect(subdivide(tri, 0.01, 50).length / 6).toBeLessThanOrEqual(60);
  });

  it('a draped mesh is anchored on the ground at every vertex (with the lift), or waits for the terrain', () => {
    const xy = [-40, 0, 0, 0, 40, 0];
    expect(drapeHeights(xy, (x) => valley(x), 0.03)).toEqual([340.03, 330.03, 340.03]);
    expect(drapeHeights(xy, (x) => (x === 0 ? null : 1), 0)).toBeNull();
  });

  it('chordGround: a point beside a bridge takes the height between its two ends, not the valley under it', () => {
    // a bridge 100 m east-west at 46.77 N over a valley 10 m deep at its middle
    const k = 111320 * Math.cos((46.77 * Math.PI) / 180), lng0 = 23.6;
    const g = (lng: number) => 330 + Math.min(10, Math.abs(((lng - lng0) * k)) / 5);
    const coords: [number, number][] = [[lng0 - 50 / k, 46.77], [lng0, 46.77], [lng0 + 50 / k, 46.77]];
    const cg = chordGround(coords, (lng) => g(lng));
    expect(cg(lng0, 46.77)).toBeCloseTo(340);
    expect(cg(lng0, 46.77 + 3 / 111320)).toBeCloseTo(340); // a lane 3 m off the way
  });

  it('the cars on a bridge drive at its ends\' height; on a plain road on the ground', () => {
    // the bridge lanes are behind ?f=drapare (core/drape-flag.ts): this checks the flagged behaviour, so the flag is on here
    DRAPE_FLAG.enabled = true;
    try {
    const k = 111320 * Math.cos((46.77 * Math.PI) / 180), lng0 = 23.6;
    const ground = (lng: number) => 330 + Math.min(10, Math.abs(((lng - lng0) * k)) / 5);
    const coords: [number, number][] = [[lng0 - 50 / k, 46.77], [lng0 - 10 / k, 46.77], [lng0 + 10 / k, 46.77], [lng0 + 50 / k, 46.77]];
    const toLocal = (lng: number, lat: number): [number, number] => [(lng - lng0) * k, (lat - 46.77) * 111320];
    const zs = (brunnel?: string) => buildLaneGraph([{ cls: 'primary', brunnel, coords }], toLocal, (lng) => ground(lng)).flatMap((l) => l.z);
    const bridge = zs('bridge'), road = zs();
    expect(bridge.length).toBeGreaterThan(0);
    expect(Math.min(...bridge)).toBeGreaterThan(339.9);
    expect(Math.min(...road)).toBeLessThan(335);
    } finally { DRAPE_FLAG.enabled = false; }
  });
});
