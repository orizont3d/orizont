// After a lost and restored context the map is mounted again (core/context-recovery.ts), and a Three layer added to
// the new map draws with a NEW shared renderer on the new context: never the dead one of the lost context, and still
// one renderer per context for every layer on it.
import { describe, expect, it, vi } from 'vitest';
import type { Map as MLMap } from 'maplibre-gl';

const made: { context: object }[] = [];
vi.mock('three', async (orig) => {
  const real = await orig<typeof import('three')>();
  class WebGLRenderer { autoClear = true; context: object; constructor(o: { context: object }) { this.context = o.context; made.push(this); } dispose() {} }
  return { ...real, WebGLRenderer };
});
vi.mock('../core/perf', () => ({ perfRenderer: () => {} }));

const { mapRenderer, releaseMapRenderer } = await import('./renderers');
const { contextReducer, initialContext } = await import('../core/context-recovery');

const mapOn = (gl: object) => ({ getCanvas: () => ({}) , gl }) as unknown as MLMap & { gl: object };

describe('a restored context rebuilds the Three layers on a new renderer', () => {
  it('restore -> new map key -> the layers of the new map share one new renderer on the new context', () => {
    const glA = {}, mapA = mapOn(glA);
    const a1 = mapRenderer(mapA, glA as WebGL2RenderingContext), a2 = mapRenderer(mapA, glA as WebGL2RenderingContext);
    expect(a1).toBe(a2);
    expect(made.length).toBe(1);

    const s = ['lost', 'restored'].reduce((st, e) => contextReducer(st, e as 'lost' | 'restored'), initialContext);
    expect(s.epoch).toBe(1);   // MapView is keyed by it: a new map, a new context

    const glB = {}, mapB = mapOn(glB);
    const b1 = mapRenderer(mapB, glB as WebGL2RenderingContext), b2 = mapRenderer(mapB, glB as WebGL2RenderingContext);
    expect(b1).toBe(b2);
    expect(b1).not.toBe(a1);
    expect((b1 as unknown as { context: object }).context).toBe(glB);
    expect(b1.autoClear).toBe(false);
    expect(made.length).toBe(2);
  });
  it('a layer let go never disposes the shared renderer the other layers still draw with', () => {
    const gl = {}, r = mapRenderer(mapOn(gl), gl as WebGL2RenderingContext);
    const dispose = vi.spyOn(r, 'dispose');
    releaseMapRenderer(r);
    expect(dispose).not.toHaveBeenCalled();
    expect(mapRenderer(mapOn(gl), gl as WebGL2RenderingContext)).toBe(r);
  });
});
