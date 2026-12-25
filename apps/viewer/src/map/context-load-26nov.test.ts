import { describe, expect, it, vi } from 'vitest';

vi.mock('three', async (orig) => {
  const real = await orig<typeof import('three')>();
  class WebGLRenderer { autoClear = true; info = { memory: {}, render: {}, programs: [] }; dispose() {} }
  return { ...real, WebGLRenderer };
});
vi.mock('../core/perf', () => ({ perfRenderer: () => {} }));

describe('one three.js renderer per map context', () => {
  it('every layer gets the same renderer', async () => {
    const { mapRenderer, releaseMapRenderer } = await import('../three/renderers');
    const map = { getCanvas: () => ({}) } as never, gl = {} as never;
    const a = mapRenderer(map, gl), b = mapRenderer(map, gl, false), c = mapRenderer(map, gl);
    expect(b).toBe(a); expect(c).toBe(a);
    releaseMapRenderer(a);
    expect(mapRenderer(map, gl)).toBe(a);
    const gl2 = {} as never;
    expect(mapRenderer(map, gl2)).not.toBe(a);
  });
  it('A layer\'s renderer-wide settings hold only for its own draw, also when the draw throws', async () => {
    const { withSettings } = await import('../three/renderers');
    const r = { toneMapping: 0, sortObjects: true, localClippingEnabled: false } as never as import('three').WebGLRenderer;
    const seen = withSettings(r, { toneMapping: 4, sortObjects: false, localClippingEnabled: true }, () => [r.toneMapping, r.sortObjects, r.localClippingEnabled]);
    expect(seen).toEqual([4, false, true]);
    expect([r.toneMapping, r.sortObjects, r.localClippingEnabled]).toEqual([0, true, false]);
    expect(() => withSettings(r, { localClippingEnabled: true }, () => { throw new Error('draw'); })).toThrow('draw');
    expect(r.localClippingEnabled).toBe(false);
  });
});

describe('the planet prefetch asks only for http(s) tiles', () => {
  it('pmtiles:// templates are left out', async () => {
    const { fetchable } = await import('./globe-prefetch');
    expect(fetchable('pmtiles://http://localhost:5426/data/cluj-napoca/flood-anar.pmtiles/{z}/{x}/{y}')).toBe(false);
    expect(fetchable('https://tiles.openfreemap.org/planet/{z}/{x}/{y}.pbf')).toBe(true);
  });
});
