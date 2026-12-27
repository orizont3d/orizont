import { describe, expect, it } from 'vitest';
import { eyeInPrism, polysInBox, type P } from '@orizont3d/viewer/core/volume-view';
import fx from './__fixtures__/horseshoe-somes.json';

// MapLibre's camera at zoom 19.9, pitch 81 (512 px world tiles, a 36.87 degree field of view: the eye 1.5 view
// heights from the centre), in local metres around the view's centre.
const [cx, cy] = fx.centre as P;
const mx = 111320 * Math.cos((cy * Math.PI) / 180), my = 110540;
const ring = (fx.ring as P[]).map(([x, y]) => [(x - cx) * mx, (y - cy) * my] as P);
const eyeAt = (zoom: number, pitch: number, bearing: number, heightPx: number): [number, number, number] => {
  const mpp = (40075016.686 * Math.cos((cy * Math.PI) / 180)) / (512 * 2 ** zoom), d = 1.5 * heightPx * mpp;
  const p = (pitch * Math.PI) / 180, b = (bearing * Math.PI) / 180, hz = d * Math.sin(p);
  return [-Math.sin(b) * hz, -Math.cos(b) * hz, d * Math.cos(p)];
};

describe('the building that vanished at zoom 19.9, pitch 81', () => {
  it('the eye stands inside the 40 m horseshoe block: it is drawn from inside', () => {
    const eye = eyeAt(19.9, 81, 90, 950); // looking east along the block, a ~950 px high map
    expect(eye[2]).toBeLessThan(fx.h); // about 12 m up, under its 40 m roof
    expect(eyeInPrism([ring], 0, fx.h, eye)).toBe(true);
  });
  it('higher up, or away from it, the eye is not inside', () => {
    expect(eyeInPrism([ring], 0, fx.h, eyeAt(17, 60, 90, 950))).toBe(false);
    expect(eyeInPrism([ring], 0, fx.h, [-77, 0, 60])).toBe(false);
    expect(eyeInPrism([ring], 0, fx.h, [200, 200, 10])).toBe(false);
  });
  it('a piece reaching into the view is kept even when its first vertex lies outside it', () => {
    const lngLat = [fx.ring as number[][]];
    // a view box over the block's south-west wing, east of the first vertex (23.547287)
    const box: [number, number, number, number] = [23.5464, 46.7645, 23.5470, 46.7649];
    const [fx0, fy0] = (fx.ring as P[])[0];
    expect(fx0 > box[2] || fy0 > box[3]).toBe(true); // the old first-vertex test dropped it
    expect(polysInBox([lngLat], box)).toBe(true);
    expect(polysInBox([lngLat], [23.55, 46.77, 23.56, 46.78])).toBe(false);
  });
});
