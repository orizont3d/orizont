import { describe, expect, it } from 'vitest';
import { stillCamera, stillDistance, stillLabels } from './still-camera';

// The ending's globe is the start's scene, its camera set so the globe lands where the fly-out lands MapLibre's.
describe("the ending's camera on the start globe scene", () => {
  it("shows the globe as the start globe's camera does at 3 radii: ~0.306 of the height in radius", () => {
    const r = Math.tan(Math.asin(1 / 3)) / Math.tan(Math.PI / 6) * 540;
    expect(stillDistance(r, 1080)).toBeCloseTo(3, 6);
  });
  const frame = { width: 1920, height: 1080, lng: 23.59, lat: 46.77, radiusPx: 183.6, cy: 1080 * 0.42 };
  const cities = [
    { id: 'cluj-napoca', name: 'Cluj-Napoca', lng: 23.59, lat: 46.77 },
    { id: 'manhattan', name: 'Manhattan', lng: -73.97, lat: 40.78 },
    { id: 'antipode', name: 'Antipode', lng: -156.41, lat: -46.77 },
  ];
  it("puts the clip's place at the globe's centre, the centre where the end card draws it", () => {
    const l = stillLabels(stillCamera(frame), { ...frame, cities, focus: 'cluj-napoca' });
    const cluj = l.find((c) => c.id === 'cluj-napoca')!;
    expect(cluj.x).toBeCloseTo(960, 3);
    expect(cluj.y).toBeCloseTo(frame.cy, 3);
    expect(cluj.focus).toBe(true);
  });
  it('names the cities seen (Manhattan from over Cluj, inside the disc), not the ones behind the globe', () => {
    const l = stillLabels(stillCamera(frame), { ...frame, cities });
    expect(l.map((c) => c.id)).toEqual(['cluj-napoca', 'manhattan']);
    const m = l[1];
    expect(Math.hypot(m.x - 960, m.y - frame.cy)).toBeLessThan(frame.radiusPx);
    expect(m.x).toBeLessThan(960);
    expect(m.focus).toBe(false);
  });
});
