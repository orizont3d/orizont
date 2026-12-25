import { describe, expect, it } from 'vitest';
import { HANDOFF, handoffCamera, mapGlobeOutlinePx, sphereOutlinePx } from './handoff';
import { HOME_TRANSITION } from './home-flight';
import { EASE } from './ease';
import { flyOutCam, globeZoom } from './ending';

const FPS = 60, H = 900, LAT = 46.77, START_D = 3, END_D = 2.1, CAM_ZOOM = 0.85, SHIFT = 150;
/** The start globe's flight (globe-start/start-view.ts): the distance on a cubic in-out over globeS. */
const startFlight = (t: number) => { const k = Math.min(1, t / HOME_TRANSITION.globeS), e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; return START_D + (END_D - START_D) * e; };

/** Every frame from the start globe's flight to the map's first second of flight: the planet's outline radius and its
 *  centre's x (px), and what draws the planet (the start globe's frame, the map's, or both cross-fading). */
function frames(waitS: number) {
  const out: { r: number; x: number; who: string }[] = [];
  const hand = handoffCamera(23.59, LAT, END_D, H, 60, CAM_ZOOM, SHIFT);
  for (let f = 0; f <= HOME_TRANSITION.globeS * FPS; f++) out.push({ r: sphereOutlinePx(startFlight(f / FPS), H, 60, CAM_ZOOM), x: SHIFT, who: 'start' });
  // Held opaque until the map has drawn (waitS), then the cross-fade: the two globes on the same outline.
  for (let f = 1; f <= (waitS + HOME_TRANSITION.fadeS) * FPS; f++) out.push({ r: mapGlobeOutlinePx(hand.zoom, H, LAT), x: hand.padding.left / 2, who: f / FPS < waitS ? 'start' : 'both' });
  // The map's flight (MapLibre's flyTo on one centre: the zoom linear in the eased progress; the padding with it).
  for (let f = 1; f <= FPS; f++) {
    const e = EASE.camera(f / FPS / HOME_TRANSITION.mapS);
    out.push({ r: mapGlobeOutlinePx(hand.zoom + (13 - hand.zoom) * e, H, LAT), x: (hand.padding.left / 2) * (1 - e), who: 'map' });
  }
  return out;
}

describe('the start globe to the map\'s globe', () => {
  for (const wait of [0, 0.4, HANDOFF.readyMaxS]) it(`never jumps, the map ready after ${wait} s`, () => {
    const fr = frames(wait);
    const sw = fr.findIndex((x) => x.who !== 'start' && x.who !== fr[0].who) - 1;
    for (let i = Math.max(1, sw - FPS / 2); i < Math.min(fr.length, sw + HOME_TRANSITION.fadeS * FPS + FPS / 4); i++) {
      // The radius grows (never shrinks) and by no more than 2 % a frame across the switch; the centre slides on.
      expect(fr[i].r).toBeGreaterThanOrEqual(fr[i - 1].r * 0.9999);
      expect(fr[i].r / fr[i - 1].r).toBeLessThan(1.02);
      expect(Math.abs(fr[i].x - fr[i - 1].x)).toBeLessThan(0.02 * fr[i].r);
    }
    // The start's frame is the planet until the map is ready; there is no frame with neither.
    expect(fr.every((x) => ['start', 'both', 'map'].includes(x.who))).toBe(true);
  });
  it('matches the outline at the switch within 0.5 %', () => {
    const hand = handoffCamera(23.59, LAT, END_D, H, 60, CAM_ZOOM, SHIFT);
    expect(Math.abs(mapGlobeOutlinePx(hand.zoom, H, LAT) / sphereOutlinePx(END_D, H, 60, CAM_ZOOM) - 1)).toBeLessThan(0.005);
  });
});

describe('the clip\'s fly-out to the end card\'s globe', () => {
  it('shrinks the planet monotonically and lands on the end card\'s outline', () => {
    const globePx = 520, toZ = globeZoom(globePx / 2, H, LAT), from: [number, number, number, number, number] = [23.58, 46.77, 16, 300, 70];
    let prev = Infinity;
    const n = 6 * FPS;
    for (let f = 0; f <= n; f++) {
      const r = mapGlobeOutlinePx(flyOutCam(from, [23.58, 46.77, toZ], f / n)[2], H, LAT);
      expect(r).toBeLessThanOrEqual(prev * 1.0001);
      prev = r;
    }
    expect(prev / (globePx / 2)).toBeCloseTo(1, 3);
  });
});
