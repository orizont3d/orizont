import { describe, expect, it } from 'vitest';
import { whenStyleReady } from './style-ready';

/** A map whose style finishes loading when `styledata` fires. */
function fakeMap() {
  let loaded = false, waiting: (() => void) | null = null;
  return {
    once: (_: string, f: () => void) => { waiting = f; },
    setProjection: () => { if (!loaded) throw new Error('Style is not done loading.'); },
    load() { loaded = true; const f = waiting; waiting = null; f?.(); },
  };
}

describe('the ending waits for the style before turning the map', () => {
  it('runs at once when the style is ready', () => {
    const m = fakeMap(); m.load();
    let done = 0;
    whenStyleReady(m as never, () => { m.setProjection(); done++; });
    expect(done).toBe(1);
  });
  it('waits for styledata instead of throwing', () => {
    const m = fakeMap();
    let done = 0;
    expect(() => whenStyleReady(m as never, () => { m.setProjection(); done++; })).not.toThrow();
    expect(done).toBe(0);
    m.load();
    expect(done).toBe(1);
  });
  it('any other error still throws', () => {
    expect(() => whenStyleReady(fakeMap() as never, () => { throw new Error('other'); })).toThrow('other');
  });
});
