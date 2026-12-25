import { afterEach, describe, expect, it, vi } from 'vitest';
import { latestChainDone, linkChain, queueChain } from './chain-queue';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => { resolve = r; });
  return { promise, resolve };
}
const flush = async (n = 30) => { for (let i = 0; i < n; i++) await Promise.resolve(); };

/** A fake map: the rings and the trees the links turn on or off, and who did it. */
function fakeMap() {
  return { rings: false, trees: false, calls: [] as string[] };
}
type Fake = ReturnType<typeof fakeMap>;

/** A step's chain as wire-later builds it: an async link (a layer's file), the rings for the step's modules, another
 *  async link, the trees for the step's theme. */
function stepChain(m: Fake, name: string, flowers: boolean, gates: { a: Promise<void>; b: Promise<void> }) {
  return (live: () => boolean) => linkChain(live, () => gates.a)
    .then(() => { m.rings = flowers; m.calls.push(`${name}:rings:${flowers ? 'on' : 'off'}`); })
    .then(() => gates.b)
    .then(() => { m.trees = flowers; m.calls.push(`${name}:trees:${flowers ? 'on' : 'off'}`); })
    .done;
}

afterEach(() => { vi.restoreAllMocks(); });

describe('three layer chains on one map (B1)', () => {
  it('an older chain still in flight never takes away what the newer one mounted, and the wait ends after the newer', async () => {
    const m = fakeMap();
    const a = { a: deferred(), b: deferred() }, b = { a: deferred(), b: deferred() };
    // A: the previous step (no flowers), started at the style's load; it stops on its first file.
    void queueChain(m, stepChain(m, 'A', false, { a: a.a.promise, b: a.b.promise }));
    // The export asks for the ready promise while A is the latest.
    const order: string[] = [];
    const ready = latestChainDone(m).then(() => order.push('ready'));
    // B: the step with the flowers, asked for while A is mid-flight.
    const bDone = queueChain(m, stepChain(m, 'B', true, { a: b.a.promise, b: b.b.promise })).then(() => order.push('B done'));
    // The adversarial order: B's files come first, A's after.
    b.a.resolve(); b.b.resolve();
    await flush();
    expect(m.calls).toEqual([]); // B waits for A
    a.a.resolve(); a.b.resolve();
    await bDone; await ready;
    expect(m.calls).toEqual(['B:rings:on', 'B:trees:on']);
    expect(m.calls.some((c) => c.startsWith('A:'))).toBe(false);
    expect(m.rings).toBe(true);
    expect(m.trees).toBe(true);
    expect(order).toEqual(['B done', 'ready']);
  });

  it('an older chain that hangs: the newer starts after the wait cap, and the older does nothing once it resumes', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const m = fakeMap();
    const a = { a: deferred(), b: deferred() };
    void queueChain(m, stepChain(m, 'A', false, { a: a.a.promise, b: a.b.promise }), 10);
    const bDone = queueChain(m, stepChain(m, 'B', true, { a: Promise.resolve(), b: Promise.resolve() }), 10);
    await bDone;
    expect(m.calls).toEqual(['B:rings:on', 'B:trees:on']);
    a.a.resolve(); a.b.resolve();
    await flush();
    expect(m.calls).toEqual(['B:rings:on', 'B:trees:on']);
    expect(m.rings && m.trees).toBe(true);
  });

  it('three requests in a row: the middle one never runs, the last mounts, the wait ends after it', async () => {
    const m = fakeMap();
    const a = deferred();
    void queueChain(m, stepChain(m, 'A', false, { a: a.promise, b: Promise.resolve() }));
    void queueChain(m, stepChain(m, 'B', false, { a: Promise.resolve(), b: Promise.resolve() }));
    void queueChain(m, stepChain(m, 'C', true, { a: Promise.resolve(), b: Promise.resolve() }));
    const ready = latestChainDone(m);
    a.resolve();
    await ready;
    expect(m.calls).toEqual(['C:rings:on', 'C:trees:on']);
  });

  it('one chain alone: its first link runs at once (as a plain call did) and every link runs in order', async () => {
    const m = fakeMap();
    const seen: string[] = [];
    const done = queueChain(m, (live) => linkChain(live, () => { seen.push('first'); }).then(() => { seen.push('second'); }).then(() => Promise.resolve().then(() => { seen.push('third'); })).done);
    expect(seen).toEqual(['first']);
    await done;
    expect(seen).toEqual(['first', 'second', 'third']);
  });

  it('a link that fails is logged with its name, the links after it run, and the next chain is not blocked', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const m = fakeMap();
    const done = queueChain(m, (live) => linkChain(live, () => undefined).then(() => Promise.reject(new Error('import failed'))).then(() => { m.rings = true; }).done);
    await done;
    expect(m.rings).toBe(true);
    expect(String(err.mock.calls[0][0])).toContain('link 2 failed');
    expect(String(err.mock.calls[0][0])).toContain('Promise.reject');
    await queueChain(m, (live) => linkChain(live, () => { m.trees = true; }).done);
    expect(m.trees).toBe(true);
  });
});
