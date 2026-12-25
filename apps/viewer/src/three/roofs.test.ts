import { describe, expect, it } from 'vitest';
import { buildRoof, drawnRoof, flatRoof, planesOf, rectFrame } from './roofs';
import type { Ring } from './walls';

// 20 m east-west, 10 m north-south, turned 30 degrees: the frame must find it whatever the turn.
const turn = (r: Ring, deg: number): Ring => r.map(([x, y]) => { const a = (deg * Math.PI) / 180; return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; });
const box: Ring = [[-10, -5], [10, -5], [10, 5], [-10, 5], [-10, -5]];

const zs = (b: { positions: number[] }) => b.positions.filter((_, i) => i % 3 === 2);
const area = (b: { positions: number[]; kinds: number[] }, kind: number) => {
  let a = 0;
  for (let i = 0; i < b.kinds.length; i += 3) {
    if (b.kinds[i] !== kind) continue;
    const p = b.positions.slice(i * 3, i * 3 + 9);
    a += Math.abs((p[3] - p[0]) * (p[7] - p[1]) - (p[6] - p[0]) * (p[4] - p[1])) / 2; // plan area
  }
  return a;
};

describe('roofs', () => {
  it('finds the long side of a turned footprint', () => {
    const f = rectFrame(turn(box, 30));
    expect(f.L).toBeCloseTo(10, 6);
    expect(f.W).toBeCloseTo(5, 6);
    expect(Math.abs(f.ux * Math.cos(Math.PI / 6) + f.uy * Math.sin(Math.PI / 6))).toBeCloseTo(1, 6);
    expect(f.cx).toBeCloseTo(0, 6);
  });

  it('covers the whole footprint, from the eave to the ridge', () => {
    for (const shape of ['gabled', 'hipped', 'half-hipped', 'pyramidal', 'skillion', 'mansard', 'gambrel', 'round', 'dome']) {
      const b = buildRoof(turn(box, 30), 12, 4, shape);
      expect(area(b, 0), shape).toBeCloseTo(200, 3);
      expect(Math.min(...zs(b)), shape).toBeCloseTo(12, 6);
      expect(Math.max(...zs(b)), shape).toBeLessThanOrEqual(16 + 1e-9);
      expect(Math.max(...zs(b)), shape).toBeGreaterThan(15.5);
    }
  });

  it('closes a gable with walls, a hip without', () => {
    const gable = buildRoof(box, 10, 3, 'gabled');
    const hip = buildRoof(box, 10, 3, 'hipped');
    // Two triangular gable ends: 2 x (10 m x 3 m / 2) of wall, two quads each (split at the ridge).
    expect(gable.kinds.filter((k) => k === 1).length).toBe(2 * 2 * 6);
    expect(hip.kinds.filter((k) => k === 1).length).toBe(0);
    // The gable's ridge runs along the long side, at the middle.
    const ridge = gable.positions.filter((_, i) => i % 3 === 1 && Math.abs(gable.positions[i + 1] - 13) < 1e-6);
    expect(ridge.every((y) => Math.abs(y) < 1e-6)).toBe(true);
  });

  it('draws only the shapes it knows', () => {
    expect(drawnRoof('gabled')).toBe(true);
    expect(drawnRoof('crosspitched')).toBe(false);
    expect(drawnRoof(null)).toBe(false);
    expect(buildRoof(box, 10, 3, 'crosspitched').positions.length).toBe(0);
    expect(buildRoof(box, 10, 0, 'gabled').positions.length).toBe(0);
    expect(planesOf('flat', 10, 5)).toEqual([]);
  });

  it('draws two pieces of one building as one roof, from the building\'s rectangle', () => {
    const frame = rectFrame(box);
    const west: Ring = [[-10, -5], [0, -5], [0, 5], [-10, 5], [-10, -5]], east: Ring = [[0, -5], [10, -5], [10, 5], [0, 5], [0, -5]];
    const halves = buildRoof(east, 10, 3, 'hipped', buildRoof(west, 10, 3, 'hipped', undefined, frame), frame);
    const whole = buildRoof(box, 10, 3, 'hipped');
    expect(area(halves, 0)).toBeCloseTo(area(whole, 0), 3);
    expect(Math.max(...zs(halves))).toBeCloseTo(13, 6);
    // A half on its own would put a hip at the cut (and a peak of 13 m only along a 0 m ridge).
    const alone = buildRoof(west, 10, 3, 'hipped');
    expect(alone.positions.some((v, i) => i % 3 === 0 && Math.abs(v + 5) < 1e-6 && Math.abs(alone.positions[i + 2] - 13) < 1e-6)).toBe(true);
  });

  it('lays the texture along the eave and down the slope, at its true length', () => {
    // A gable over 20 x 10 m rising 5 m: each slope is 5 m in plan, sqrt(50) on the slope, both counted from the ridge
    // (so the rows of the two sides meet there); the across axis runs along the ridge (20 m).
    const b = buildRoof(box, 10, 5, 'gabled');
    const roof = b.kinds.map((k, i) => (k === 0 ? [b.uvs[i * 2], b.uvs[i * 2 + 1]] : null)).filter((x): x is number[] => !!x);
    const span = (j: number) => Math.max(...roof.map((x) => x[j])) - Math.min(...roof.map((x) => x[j]));
    expect(span(0)).toBeCloseTo(20, 6);
    expect(span(1)).toBeCloseTo(Math.hypot(5, 5), 6);
    expect(b.uvs.length).toBe(b.kinds.length * 2);
  });

  it('lays a flat roof just above the top', () => {
    const f = flatRoof(box, 12);
    expect(area(f, 0)).toBeCloseTo(200, 6);
    expect(zs(f).every((z) => Math.abs(z - 12.05) < 1e-9)).toBe(true);
  });

  it('handles an L-shaped footprint without holes', () => {
    const L: Ring = [[0, 0], [20, 0], [20, 8], [8, 8], [8, 20], [0, 20], [0, 0]];
    expect(area(buildRoof(L, 6, 3, 'hipped'), 0)).toBeCloseTo(20 * 8 + 8 * 12, 3);
  });
});

describe('the OSM roof:shape spellings the data may carry', () => {
  it('gable, hip, half_hipped, pyramid, shed and their cases are drawn as the shapes they name; flat is not', async () => {
    const { roofShape } = await import('../core/building-look');
    expect(roofShape('gable')).toBe('gabled');
    expect(roofShape(' Gabled ')).toBe('gabled');
    expect(roofShape('hip')).toBe('hipped');
    expect(roofShape('half_hipped')).toBe('half-hipped');
    expect(roofShape('pyramid')).toBe('pyramidal');
    expect(roofShape('shed')).toBe('skillion');
    expect(roofShape('flat')).toBeNull();
    expect(roofShape(undefined)).toBeNull();
    expect(drawnRoof('hip')).toBe(true);
    const a = buildRoof(box, 6, 3, 'gable'), b = buildRoof(box, 6, 3, 'gabled');
    expect(a.positions.length).toBeGreaterThan(0);
    expect(a.positions).toEqual(b.positions);
  });
});
