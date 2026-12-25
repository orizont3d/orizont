import { describe, expect, it } from 'vitest';
import { OUT_MAX, hh32, placePiece, plantHash, plantPieces, plantSpots, plantsNear, type FacadeWall } from './facade-walls';

// The shader's hh in plain double precision, written from the GLSL (city-shaders.ts) independently of the port.
function hhRef(x: number, y: number) {
  const fr = (v: number) => v - Math.floor(v);
  let a = fr(x * 0.1031), b = fr(y * 0.1031), c = fr(x * 0.1031);
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d; b += d; c += d;
  return fr((a + b) * c);
}
const shaderChoice = (cellX: number, row: number, seed: number) => hhRef(cellX * 2.3 + seed * 17 + 11, row * 2.3 + seed * 17 + 11);

const wall = (o: Partial<FacadeWall> = {}): FacadeWall => ({ x0: 10, y0: 5, x1: 40, y1: 25, ground: 2, foot: 0, top: 24, seed: 0.4321, litDay: 24, kind: 0, pier: 0.6, index: 3, ...o });
const P = { cellW: 3, cellH: 3.2, share: 0.55, glassFromH: 0 };

describe('facade plants in 3D (fx.facadePlants.real3d)', () => {
  it('the TS hash follows the shader formula for sample inputs', () => {
    const samples: [number, number][] = [[0, 0], [1.5, 2.25], [12.3, 7.7], [33.1, 0.4], [104.6, 21.9]];
    // float32 step for step, as the GPU computes it (values from an independent numpy float32 port of the GLSL)
    const f32: number[] = [0, 0.5367431640625, 0.547119140625, 0.0728759765625, 0.08740234375];
    samples.forEach(([x, y], i) => expect(hh32(x, y)).toBeCloseTo(f32[i], 6));
    const cases: [number, number, number, number][] = [[0, 1, 0.1, 0.646240234375], [3, 2, 0.5, 0.388671875], [95, 4, 0.98765, 0.79541015625], [7, 6, 0.00321, 0.3271484375]];
    for (const [cx, row, seed, want] of cases) expect(plantHash(cx, row, seed)).toBeCloseTo(want, 6);
    // and near the formula in double precision (float32 rounding alone apart)
    for (const [x, y] of samples) expect(Math.abs(hh32(x, y) - hhRef(x, y))).toBeLessThan(1e-2);
    // (the window choice itself runs at magnitudes where only float32 is faithful: a double differs there, the GPU does not)
    void shaderChoice;
    for (let i = 0; i < 200; i++) { const h = plantHash(i % 40, 1 + (i % 7), (i * 0.137) % 1); expect(h).toBeGreaterThanOrEqual(0); expect(h).toBeLessThan(1); }
  });

  it('picks the shader windows: first floor up, under litDay, none on party or glass walls', () => {
    const w = wall();
    const spots = plantSpots([w], P);
    expect(spots.length).toBeGreaterThan(0);
    for (const s of spots) {
      expect(s.row).toBeGreaterThanOrEqual(1);
      expect((s.row + 0.25) * P.cellH).toBeLessThanOrEqual(w.litDay);
      expect(plantHash(s.cellX, s.row, w.seed)).toBeLessThanOrEqual(P.share);
    }
    // the share is about the shader's
    const many = plantSpots(Array.from({ length: 60 }, (_, i) => wall({ index: i, seed: (i * 0.0731) % 1 })), P);
    const all = plantSpots(Array.from({ length: 60 }, (_, i) => wall({ index: i, seed: (i * 0.0731) % 1 })), { ...P, share: 1 });
    expect(many.length / all.length).toBeGreaterThan(0.45); expect(many.length / all.length).toBeLessThan(0.65);
    expect(plantSpots([wall({ pier: -1 })], P)).toHaveLength(0);
    expect(plantSpots([wall({ kind: 3 })], P)).toHaveLength(0);
    expect(plantSpots([wall({ top: 30 })], { ...P, glassFromH: 30 })).toHaveLength(0);
    expect(plantSpots([wall({ litDay: 0 })], P)).toHaveLength(0);
  });

  it('every piece sits on its wall: within OUT_MAX outside its plane, within its extent, none below the first floor', () => {
    const walls = Array.from({ length: 40 }, (_, i) => wall({ x0: i * 5, y0: -i * 3, x1: i * 5 + 8 + (i % 5) * 4, y1: -i * 3 + 6 - (i % 3) * 4, index: i, seed: (i * 0.191) % 1, ground: i % 4, litDay: 6 + (i % 6) * 3.2, top: 30 }));
    const spots = plantSpots(walls, P);
    const { planters, leaves } = plantsNear(walls, spots, [0, 0], [50, 0], 1e6, 1e6);
    expect(planters.length).toBe(spots.length);
    expect(leaves.length).toBeGreaterThanOrEqual(3 * planters.length);
    for (const p of [...planters, ...leaves]) {
      const w = walls[p.wall], dx = w.x1 - w.x0, dy = w.y1 - w.y0, len = Math.hypot(dx, dy);
      const [x, y, z] = placePiece(walls, p);
      const out = ((x - w.x0) * dy - (y - w.y0) * dx) / len;         // signed distance along the outward normal
      const along = ((x - w.x0) * dx + (y - w.y0) * dy) / len;
      expect(out).toBeGreaterThan(0); expect(out).toBeLessThanOrEqual(OUT_MAX);
      expect(out + p.sy).toBeLessThanOrEqual(OUT_MAX + 0.05);
      expect(along).toBeGreaterThanOrEqual(0); expect(along).toBeLessThanOrEqual(len);
      expect(z).toBeGreaterThanOrEqual(w.ground + w.foot); expect(z).toBeLessThanOrEqual(w.ground + w.top);
      expect(z - p.sz).toBeGreaterThanOrEqual(w.ground + P.cellH - 0.8); // a trail hangs at most 0.8 m under the first floor's slab
    }
    for (const p of planters) expect(p.z - p.sz).toBeGreaterThanOrEqual(walls[p.wall].ground + P.cellH - 0.05);
  });

  it('keeps the radius and the cap, nearest first', () => {
    const walls = Array.from({ length: 30 }, (_, i) => wall({ x0: i * 40, y0: 0, x1: i * 40 + 30, y1: 0, index: i, seed: (i * 0.37) % 1 }));
    const spots = plantSpots(walls, P);
    const near = plantsNear(walls, spots, [0, 0], [0, 0], 250, 1e6);
    for (const p of near.planters) expect(Math.hypot(...placePiece(walls, p).slice(0, 2) as [number, number])).toBeLessThan(252);
    const capped = plantsNear(walls, spots, [0, 0], [0, 0], 1e6, 100);
    expect(capped.planters.length + capped.leaves.length).toBeLessThanOrEqual(100);
    expect(Math.max(...capped.planters.map((p) => p.wall))).toBeLessThan(5);
    const one = plantPieces(walls, spots[0]);
    expect(one.leaves.length).toBeGreaterThanOrEqual(3);
  });
  it('bigger bushes clearly out of the facade, trails hanging a little', () => {
    const walls = Array.from({ length: 30 }, (_, i) => wall({ x0: i * 5, y0: 0, x1: i * 5 + 12, y1: 4, index: i, seed: (i * 0.173) % 1, litDay: 15, top: 30 }));
    const { leaves } = plantsNear(walls, plantSpots(walls, P), [0, 0], [50, 0], 1e6, 1e6);
    const bushes = leaves.filter((l) => l.role === 'bush'), trails = leaves.filter((l) => l.role === 'trail');
    expect(trails.length).toBeGreaterThan(0);
    for (const b of bushes) { expect(b.sx).toBeGreaterThanOrEqual(0.26); expect(b.out + b.sy).toBeGreaterThanOrEqual(0.45); }
    for (const t of trails) expect(t.sz).toBeGreaterThanOrEqual(0.26);
  });
});
