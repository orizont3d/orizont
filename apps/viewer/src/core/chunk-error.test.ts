import { describe, expect, it } from 'vitest';
import { CHUNK_BODY, isChunkError, RELOAD_EVERY_MS, RELOAD_KEY, reloadAfterUpdate } from './chunk-error';

describe('a part that failed to load', () => {
  it('recognises the browsers wordings', () => {
    for (const m of ['Failed to fetch dynamically imported module: https://x/assets/a.js', 'error loading dynamically imported module', 'Importing a module script failed.', 'Loading chunk 12 failed.']) expect(isChunkError(m), m).toBe(true);
  });
  it('does not call an ordinary error a load failure', () => {
    for (const m of ['boom', 'Cannot read properties of undefined', 'fetch failed for manifest']) expect(isChunkError(m), m).toBe(false);
  });
  it('the message exists in both languages', () => {
    expect(CHUNK_BODY.ro).toContain('Reîncarcă'); expect(CHUNK_BODY.en).toContain('Reload');
  });
});

// After a new version, one automatic reload, guarded in session storage so it never loops.
describe('one reload after an update, never a loop', () => {
  const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, m }; };
  it('reloads once, not again within the window, again after it', () => {
    const store = memory();
    let reloads = 0;
    const go = (now: number, path = '/') => reloadAfterUpdate({ store, path, now, online: true, reload: () => { reloads++; } });
    expect(go(1_000)).toBe(true);
    expect(reloads).toBe(1);
    expect(JSON.parse(store.m.get(RELOAD_KEY)!)).toEqual({ '/': 1_000 });
    // the page came back and the same part failed again: no second reload, the error is said instead
    expect(go(5_000)).toBe(false);
    expect(go(1_000 + RELOAD_EVERY_MS - 1)).toBe(false);
    expect(reloads).toBe(1);
    // another path has its own reload
    expect(go(6_000, '/manhattan')).toBe(true);
    expect(reloads).toBe(2);
    expect(go(1_000 + RELOAD_EVERY_MS)).toBe(true);
    expect(reloads).toBe(3);
  });
  it('no reload without a guard (no storage, blocked storage, a value not kept) or offline', () => {
    let reloads = 0;
    const reload = () => { reloads++; };
    expect(reloadAfterUpdate({ store: null, path: '/', now: 1, online: true, reload })).toBe(false);
    expect(reloadAfterUpdate({ store: { getItem: () => { throw new Error('blocked'); }, setItem: () => {} }, path: '/', now: 1, online: true, reload })).toBe(false);
    expect(reloadAfterUpdate({ store: { getItem: () => null, setItem: () => {} }, path: '/', now: 1, online: true, reload })).toBe(false);
    expect(reloadAfterUpdate({ store: memory(), path: '/', now: 1, online: false, reload })).toBe(false);
    expect(reloads).toBe(0);
  });
  it('a value that is not ours is started again, not trusted', () => {
    const store = memory();
    store.setItem(RELOAD_KEY, 'not json');
    let reloads = 0;
    expect(reloadAfterUpdate({ store, path: '/', now: 1, online: true, reload: () => { reloads++; } })).toBe(true);
    expect(reloads).toBe(1);
  });
});
