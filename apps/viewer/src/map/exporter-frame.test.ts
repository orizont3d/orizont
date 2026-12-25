import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('window', globalThis); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

/** A map that draws a frame on triggerRepaint (or never, `dead`). */
function fakeMap(dead = false) {
  const on = new Map<string, () => void>();
  return {
    once: (ev: string, fn: () => void) => { on.set(ev, fn); },
    off: (ev: string) => { on.delete(ev); },
    triggerRepaint: () => { if (!dead) setTimeout(() => { const fn = on.get('render'); on.delete('render'); fn?.(); }, 16); },
    getCanvas: () => ({}) as HTMLCanvasElement,
  };
}

describe('one frame of the export', () => {
  it('draws and reads the frame in its render event', async () => {
    const { drawOnceOf } = await import('./exporter');
    const read = vi.fn();
    const p = drawOnceOf(fakeMap() as never, read, 20);
    await vi.advanceTimersByTimeAsync(20);
    await expect(p).resolves.toBeUndefined();
    expect(read).toHaveBeenCalledOnce();
  });
  it('fails with the read\'s own error instead of waiting forever', async () => {
    const { drawOnceOf } = await import('./exporter');
    const p = drawOnceOf(fakeMap() as never, () => { throw new Error('the grab threw'); }, 20);
    const caught = p.catch((e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(20);
    expect(await caught).toBe('the grab threw');
  });
  it('fails at once, naming it, when the map\'s WebGL context is lost', async () => {
    const { drawOnceOf, LOST } = await import('./exporter');
    const read = vi.fn();
    await expect(drawOnceOf(fakeMap() as never, read, 20, () => {}, () => true)).rejects.toThrow(LOST);
    expect(read).not.toHaveBeenCalled();
    expect(LOST).toMatch(/WebGL context was lost/);
  });
  it('fails after its timeout when the map draws no frame (a layer\'s render failing)', async () => {
    const { drawOnceOf, DRAW_TIMEOUT } = await import('./exporter');
    expect(DRAW_TIMEOUT).toBeLessThanOrEqual(60);
    const p = drawOnceOf(fakeMap(true) as never, () => {}, 20);
    const caught = p.catch((e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(19_999);
    let settled = false; void p.then(() => { settled = true; }, () => { settled = true; });
    await Promise.resolve();
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(2);
    expect(await caught).toMatch(/drew no frame in 20 s/);
  });
});

/** A map whose sources load as `loaded` says; it renders once on triggerRepaint (`silent`: never), or every frame
 *  (`forever`: a layer asking for frames all the time). */
function tilesMap(loaded: Record<string, boolean>, mode: 'once' | 'silent' | 'forever' = 'once') {
  const on = new Set<() => void>();
  if (mode === 'forever') setInterval(() => on.forEach((f) => f()), 16);
  return {
    getStyle: () => ({ sources: Object.fromEntries(Object.keys(loaded).map((k) => [k, {}])) }),
    isSourceLoaded: (id: string) => loaded[id],
    isMoving: () => false,
    on: (_: string, fn: () => void) => { on.add(fn); },
    off: (_: string, fn: () => void) => { on.delete(fn); },
    triggerRepaint: () => { if (mode === 'once') setTimeout(() => on.forEach((f) => f()), 16); },
    listeners: () => on.size,
  };
}

describe('a frame\'s wait for its tiles', () => {
  it('a source that never loads keeps one frame the whole wait, then the next frames only a short one', async () => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
    const { settleOf, SETTLE_WAIT, STUCK_WAIT } = await import('./exporter');
    const m = tilesMap({ base: true, dem: false }), stuck = new Set<string>();
    let t = Date.now();
    const first = settleOf(m as never, stuck);
    await vi.advanceTimersByTimeAsync(SETTLE_WAIT * 1000 + 50);
    expect(await first).toEqual(['dem']);
    expect(stuck.has('dem')).toBe(true);
    expect(Date.now() - t).toBeGreaterThanOrEqual(SETTLE_WAIT * 1000);
    t = Date.now();
    const next = settleOf(m as never, stuck);
    await vi.advanceTimersByTimeAsync(STUCK_WAIT * 1000 + 50);
    expect(await next).toEqual(['dem']);
    expect(Date.now() - t).toBeLessThanOrEqual(STUCK_WAIT * 1000 + 100);
    expect(console.info).toHaveBeenCalledWith(expect.stringMatching(/waited .* s for dem/));
  });
  it('tiles that finish with no render after them: seen within a poll, not after 15 s', async () => {
    const { settleOf, POLL_MS } = await import('./exporter');
    const loaded = { base: false };
    const m = tilesMap(loaded, 'silent'), t = Date.now();
    const p = settleOf(m as never, new Set());
    await vi.advanceTimersByTimeAsync(300);
    loaded.base = true;
    await vi.advanceTimersByTimeAsync(POLL_MS + 5);
    expect(await p).toEqual([]);
    expect(Date.now() - t).toBeLessThan(400);
    expect(m.listeners()).toBe(0);
  });
  it('a map repainting forever with every tile loaded: resolves at once', async () => {
    const { settleOf, POLL_MS } = await import('./exporter');
    const m = tilesMap({ base: true, dem: true }, 'forever'), t = Date.now();
    const p = settleOf(m as never, new Set());
    await vi.advanceTimersByTimeAsync(POLL_MS + 5);
    expect(await p).toEqual([]);
    expect(Date.now() - t).toBeLessThanOrEqual(POLL_MS + 5);
  });
  it('every source loaded: no wait beyond the frame, and a source that loads again leaves the stuck ones', async () => {
    const { settleOf } = await import('./exporter');
    const stuck = new Set(['dem']);
    const p = settleOf(tilesMap({ base: true, dem: true }) as never, stuck);
    await vi.advanceTimersByTimeAsync(20);
    expect(await p).toEqual([]);
    expect(stuck.size).toBe(0);
  });
});

describe('a frame waits for the 3D tiles too', () => {
  it('every source loaded but the point cloud still loading: the frame waits for it, then goes on at once', async () => {
    const { settleOf, POLL_MS } = await import('./exporter');
    const { waitAlsoFor } = await import('./settle-wait');
    const m = tilesMap({ base: true }, 'silent');
    let busy = true;
    const off = waitAlsoFor(m, 'tiles3d:pixel-cloud', () => busy);
    const t = Date.now();
    let done = false;
    const p = settleOf(m as never, new Set()).then((x) => { done = true; return x; });
    await vi.advanceTimersByTimeAsync(1000);
    expect(done).toBe(false);
    busy = false;
    await vi.advanceTimersByTimeAsync(POLL_MS + 5);
    expect(await p).toEqual([]);
    expect(Date.now() - t).toBeLessThan(1000 + 2 * POLL_MS);
    off();
  });
  it('a cloud stuck on an earlier frame still gets the whole wait on the next', async () => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { settleOf, SETTLE_WAIT, STUCK_WAIT } = await import('./exporter');
    const { waitAlsoFor } = await import('./settle-wait');
    const m = tilesMap({ base: true }, 'silent');
    let busy = true;
    const off = waitAlsoFor(m, 'tiles3d:pixel-cloud', () => busy);
    const stuck = new Set<string>(['tiles3d:pixel-cloud']);
    const p = settleOf(m as never, stuck);
    await vi.advanceTimersByTimeAsync(STUCK_WAIT * 1000 + 300);
    busy = false;
    await vi.advanceTimersByTimeAsync(200);
    expect(await p).toEqual([]);
    expect(stuck.has('tiles3d:pixel-cloud')).toBe(false);
    expect(SETTLE_WAIT).toBeGreaterThan(STUCK_WAIT);
    off();
  });
  it('a cloud that never finishes: named in the frame\'s missing list after the cap, like a source', async () => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
    const { settleOf, SETTLE_WAIT } = await import('./exporter');
    const { waitAlsoFor } = await import('./settle-wait');
    const m = tilesMap({ base: true }, 'silent');
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const off = waitAlsoFor(m, 'tiles3d:pixel-cloud', () => true);
    const p = settleOf(m as never, new Set());
    await vi.advanceTimersByTimeAsync(SETTLE_WAIT * 1000 + 50);
    expect(await p).toEqual(['tiles3d:pixel-cloud']);
    // never a silent incomplete frame
    expect(err).toHaveBeenCalledWith(expect.stringMatching(/INCOMPLETE FRAME.*tiles3d:pixel-cloud/));
    off();
    const { alsoLoading } = await import('./settle-wait');
    expect(alsoLoading(m)).toEqual([]);
  });
});
