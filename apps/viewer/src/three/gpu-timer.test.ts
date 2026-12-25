// F10: the GPU timer against a fake WebGL2 (results arrive frames later, a disjoint drops them, no extension = no-op).
import { describe, expect, it } from 'vitest';
import { GpuTimer, gpuLine, gpuTime } from './gpu-timer';

function fakeGl(withExt = true) {
  let id = 0, disjoint = false;
  const ready = new Map<object, number>();
  const gl = {
    QUERY_RESULT: 1, QUERY_RESULT_AVAILABLE: 2, begun: 0,
    getExtension: (n: string) => (withExt && n === 'EXT_disjoint_timer_query_webgl2' ? { TIME_ELAPSED_EXT: 10, GPU_DISJOINT_EXT: 11 } : null),
    createQuery: () => ({ id: ++id }),
    deleteQuery: () => {},
    beginQuery: () => { gl.begun++; },
    endQuery: () => {},
    getParameter: (p: number) => (p === 11 ? disjoint : 0),
    getQueryParameter: (q: object, p: number) => (p === 2 ? ready.has(q) : ready.get(q)),
  };
  return { gl, finish: (q: object, ms: number) => ready.set(q, ms * 1e6), setDisjoint: (d: boolean) => { disjoint = d; }, queries: () => id };
}

describe('GpuTimer', () => {
  it('times a draw, reads it back when the GPU has it, reuses its queries', () => {
    const f = fakeGl(), t = new GpuTimer(f.gl as never);
    expect(t.available).toBe(true);
    expect(t.time('trees', () => 7)).toBe(7);
    expect(t.poll()).toBe(0); // not ready yet: no stall
    const pend = (t as unknown as { pending: { q: object }[] }).pending;
    f.finish(pend[0].q, 1.5);
    expect(t.poll()).toBe(1);
    t.time('trees', () => 0);
    expect(f.queries()).toBe(1); // the same query again
    f.finish((t as unknown as { pending: { q: object }[] }).pending[0].q, 2.5);
    t.poll();
    expect(t.stats().trees).toMatchObject({ mean: 2, max: 2.5, n: 2 });
    expect(gpuLine(t.stats())).toBe('gpu: trees 2.00 ms (p95 2.50)');
  });
  it('drops results across a disjoint; does not nest', () => {
    const f = fakeGl(), t = new GpuTimer(f.gl as never);
    t.time('a', () => t.time('b', () => 0));
    expect(f.gl.begun).toBe(1);
    f.finish((t as unknown as { pending: { q: object }[] }).pending[0].q, 3);
    f.setDisjoint(true);
    t.poll();
    expect(t.stats()).toEqual({});
  });
  it('without the extension, or without &perf=1: only the draw', () => {
    const f = fakeGl(false), t = new GpuTimer(f.gl as never);
    expect(t.available).toBe(false);
    expect(t.time('x', () => 3)).toBe(3);
    expect(t.poll()).toBe(0);
    const g = fakeGl();
    expect(gpuTime(g.gl as never, 'x', () => 4)).toBe(4);
    expect(g.gl.begun).toBe(0);
  });
});
