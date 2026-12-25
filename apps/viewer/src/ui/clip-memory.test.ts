import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Manifest } from '@orizont3d/data/manifest';
import { closeBitmaps } from './close-bitmaps';
import { withSight } from './use-sight-series';

describe('the clip\'s memory', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('the same manifest and section list: the same object (the bug: a new one at every render)', () => {
    const manifest = { viewshed: { stats: {} } } as unknown as Manifest, list = [{ id: 'west-city' }] as never;
    const a = withSight(manifest, list), b = withSight(manifest, list);
    expect(a).toBe(b);
    expect(a.sight?.series).toBe(list);
    expect(withSight(manifest, [{ id: 'west-city' }] as never)).not.toBe(a);
  });
  it('every bitmap of a replaced chart set and end card is closed, once', () => {
    class FakeBitmap { closed = 0; close() { this.closed++; } }
    vi.stubGlobal('ImageBitmap', FakeBitmap);
    const imgs = [new FakeBitmap(), new FakeBitmap(), new FakeBitmap()];
    const charts = { images: new Map([['a:-1', imgs[0]], ['a:0', imgs[1]]]) };
    const end = { assets: { thumbs: [imgs[2], null], logo: imgs[2] } };
    expect(closeBitmaps(charts.images)).toBe(2);
    expect(closeBitmaps(end)).toBe(1);
    expect(imgs.map((b) => b.closed)).toEqual([1, 1, 1]);
  });
});
