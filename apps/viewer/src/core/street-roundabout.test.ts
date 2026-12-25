import { describe, expect, it } from 'vitest';
import { withRoundabout, type SurfaceLine } from './street-surface';

const line = (coords: [number, number][], marks = 7): SurfaceLine => ({ coords, width: 7, footway: 1.75, marks, seed: 0.1 });

describe('withRoundabout', () => {
  const rb = { x: 0, y: 0, r: 8.8, hw: 3.5 };
  const ringWays = [line([[8.8, 0], [0, 8.8]]), line([[0, 8.8], [-8.8, 0]])];
  const arm = line([[40, 0], [20, 0], [10, 0], [8.8, 0]]);
  const out = withRoundabout([...ringWays, arm], rb, () => 2);
  it('takes the mapped ring ways out and adds one closed ring round the island', () => {
    const rings = out.filter((l) => l.coords.length === 49);
    expect(rings).toHaveLength(1);
    const ring = rings[0];
    expect(ring.coords[48][0]).toBeCloseTo(ring.coords[0][0]); expect(ring.coords[48][1]).toBeCloseTo(ring.coords[0][1]);
    expect(ring.marks).toBe(0);
    expect(ring.walkL?.[0]).toBeCloseTo(5.25, 1);
    expect(ring.z?.[0]).toBeCloseTo(2.015);
    expect(out.length).toBe(2);
  });
  it('keeps the arm into the ring, its markings and footways stopped short of it', () => {
    const a = out.find((l) => l.coords[0][0] === 40)!;
    expect(a.coords.at(-1)).toEqual([10, 0]); // the last segment lay wholly under the ring
    expect(a.off).toEqual([false, true]);
    expect(a.walkL).toEqual([1.75, 1.75, 0]);
  });
  it('leaves the lines far from the ring as they were', () => {
    const far = line([[100, 100], [140, 100]]);
    expect(withRoundabout([far], rb, () => 0)[0]).toBe(far);
  });
});
