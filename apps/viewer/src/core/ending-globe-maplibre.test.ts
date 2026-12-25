// The end card's landing is checked against MapLibre's own formulas, not against our model. MapLibre (maplibre-gl
// 6.x, vertical_perspective_transform.ts): the sphere's radius is worldSize / (2 pi) / cos(lat) at worldSize = 512 *
// 2 ** zoom, the camera 0.5 / tan(fov / 2) * height from the center with fov = 0.6435011087932844 rad, so the outline
// on screen is d R / sqrt((d + R)^2 - R^2). The fly-out lands at globeZoom(disc / 2, the map canvas's own height,
// lat): that zoom must draw MapLibre's globe as wide as the card's disc on the frame it is exported at (2560 x 1440,
// 1080 x 1350, 1080 x 1920) and on a 1080-tall preview.
import { describe, expect, it } from 'vitest';
import { globeRadiusAt, globeZoom, handoverAt } from './ending';
import { endGlobePx } from '../ui/end-card-draw';

const FOV = 0.6435011087932844, RAD = Math.PI / 180;
const mapLibreOutline = (zoom: number, lat: number, height: number) => {
  const R = (512 * 2 ** zoom) / (2 * Math.PI) / Math.cos(lat * RAD), d = (0.5 / Math.tan(FOV / 2)) * height;
  return (d * R) / Math.sqrt((d + R) ** 2 - R * R);
};

describe('the end card lands on a globe as wide as MapLibre draws it (no 1080 assumption)', () => {
  const frames: [string, number, number, '16x9' | '4x5' | '9x16'][] = [['16:9 export', 2560, 1440, '16x9'], ['16:9 preview', 1920, 1080, '16x9'], ['4:5', 1080, 1350, '4x5'], ['9:16', 1080, 1920, '9x16']];
  for (const [name, w, h, format] of frames) for (const lat of [46.7697, 40.7681, 0]) {
    it(`${name} at ${lat} N`, () => {
      const disc = endGlobePx(w, h, format) / 2, land = globeZoom(disc, h, lat);
      expect(mapLibreOutline(land, lat, h)).toBeCloseTo(disc, 6);
      expect(globeRadiusAt(land, h, lat)).toBeCloseTo(mapLibreOutline(land, lat, h), 6);
      // the hand-over's disc scale on the same canvas: whole (1) at the landing
      expect(handoverAt(1, land + 2, land, (x) => x, { r0: disc, c: 1.5 * h }, land).scale).toBeCloseTo(1, 9);
    });
  }
});
