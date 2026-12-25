// The live viewshed: the tile grid around a point, the Terrarium decoding, the sweep and its honesty about curvature.
import { describe, expect, it } from 'vitest';
import { gridFor, HIDDEN, hexToRgb, lngLatToTile, metresPerPixel, OUTSIDE, paint, parseViewshedVariant, SEEN, terrarium, tileToLngLat, viewshed, viewshedVariant } from './viewshed';

describe('terrain grid', () => {
  it('decodes Terrarium and round-trips tile coordinates', () => {
    expect(terrarium(128, 0, 0)).toBe(0);
    expect(terrarium(129, 44, 0)).toBe(300);
    const t = lngLatToTile(23.5806, 46.7762, 12);
    const [lng, lat] = tileToLngLat(t.x, t.y, 12);
    expect(lng).toBeCloseTo(23.5806, 5); expect(lat).toBeCloseTo(46.7762, 5);
    expect(metresPerPixel(0, 0)).toBeCloseTo(156543.03, 1);
  });
  it('picks the finest zoom that keeps the raster under maxPx and covers the radius with whole tiles', () => {
    const g = gridFor(23.5806, 46.7762, 15, 1024);
    expect((2 * 15000) / g.mpp).toBeLessThanOrEqual(1024);
    expect((2 * 15000) / metresPerPixel(46.7762, g.z + 1)).toBeGreaterThan(1024);
    expect(g.width % 256).toBe(0); expect(g.height % 256).toBe(0);
    expect(g.tiles.length).toBe((g.width / 256) * (g.height / 256));
    expect(g.centre.x).toBeGreaterThanOrEqual(g.rPx); expect(g.width - g.centre.x).toBeGreaterThanOrEqual(g.rPx);
    expect(g.centre.y).toBeGreaterThanOrEqual(g.rPx); expect(g.height - g.centre.y).toBeGreaterThanOrEqual(g.rPx);
    // The corners are the tiles' own: top-left north-west of the point, bottom-right south-east of it.
    expect(g.corners[0][0]).toBeLessThan(23.5806); expect(g.corners[0][1]).toBeGreaterThan(46.7762);
    expect(g.corners[2][0]).toBeGreaterThan(23.5806); expect(g.corners[2][1]).toBeLessThan(46.7762);
    // A small radius at a high zoom cap: the zoom stops at the cap.
    expect(gridFor(0, 0, 0.1, 1024, 12).z).toBe(12);
  });
});

describe('viewshed sweep', () => {
  const W = 64, H = 64;
  const flat = () => new Float32Array(W * H).fill(100);
  it('sees the whole disc on a flat plain and nothing outside the radius', () => {
    const r = viewshed(flat(), W, H, 32, 32, 2, 30, 20);
    expect(r.ground).toBe(100); expect(r.eye).toBe(102);
    expect(r.seen).toBe(r.inside);
    expect(r.inside).toBeGreaterThan(Math.PI * 19 * 19); expect(r.inside).toBeLessThan(Math.PI * 21 * 21);
    expect(r.mask[0]).toBe(OUTSIDE); expect(r.mask[32 * W + 32]).toBe(SEEN);
    expect(r.km2).toBeCloseTo((r.seen * 900) / 1e6, 6);
  });
  it('hides the ground behind a ridge, and sees a ridge-top beyond it', () => {
    const h = flat();
    for (let y = 0; y < H; y++) h[y * W + 40] = 160; // a wall 8 cells east of the eye
    for (let y = 0; y < H; y++) h[y * W + 50] = 400; // a higher ridge further east
    const r = viewshed(h, W, H, 32, 32, 2, 30, 24);
    expect(r.mask[32 * W + 39]).toBe(SEEN);
    expect(r.mask[32 * W + 40]).toBe(SEEN);
    expect(r.mask[32 * W + 41]).toBe(HIDDEN); expect(r.mask[32 * W + 45]).toBe(HIDDEN);
    expect(r.mask[32 * W + 50]).toBe(SEEN);
    expect(r.mask[32 * W + 24]).toBe(SEEN); // the flat west is untouched
    expect(r.seen).toBeLessThan(r.inside);
  });
  it('lets the Earth curve away: a flat plain drops out of sight at a few tens of km', () => {
    // Cells of 1 km: the far plain, 30 km out, sits ~70 m below the eye's horizon at 2 m and is hidden.
    const h = new Float32Array(W * H).fill(0);
    const r = viewshed(h, W, H, 32, 32, 2, 1000, 30);
    expect(r.mask[32 * W + 33]).toBe(SEEN);
    expect(r.mask[32 * W + 60]).toBe(HIDDEN);
    const none = viewshed(h, W, H, 32, 32, 2, 1000, 30, 1); // no curvature at all (refraction 1) = all seen
    expect(none.seen).toBe(none.inside);
  });
  it('treats a missing tile as sea level instead of failing', () => {
    const h = flat(); h.fill(NaN, 0, W * 8);
    const r = viewshed(h, W, H, 32, 32, 2, 30, 30);
    expect(r.seen).toBeGreaterThan(0); expect(Number.isFinite(r.km2)).toBe(true);
  });
});

describe('paint and variant', () => {
  it('paints seen and hidden in their colours, outside transparent', () => {
    const px = paint(new Uint8Array([OUTSIDE, HIDDEN, SEEN]), [10, 20, 30], 0.5, [1, 2, 3], 0.25);
    expect([...px.slice(0, 4)]).toEqual([0, 0, 0, 0]);
    expect([...px.slice(4, 8)]).toEqual([1, 2, 3, 64]);
    expect([...px.slice(8, 12)]).toEqual([10, 20, 30, 128]);
    expect(hexToRgb('#0b0e18')).toEqual([11, 14, 24]); expect(hexToRgb('#fff')).toEqual([255, 255, 255]); expect(hexToRgb('red')).toEqual([0, 0, 0]);
  });
  it('writes the clicked point as a URL-safe variant and reads it back', () => {
    const v = viewshedVariant(23.58061, 46.77619);
    expect(v).toBe('23.5806_46.7762');
    expect(parseViewshedVariant(v)).toEqual({ lng: 23.5806, lat: 46.7762 });
    expect(parseViewshedVariant('cetatuia')).toBeUndefined(); expect(parseViewshedVariant('200_10')).toBeUndefined(); expect(parseViewshedVariant(undefined)).toBeUndefined();
  });
});
