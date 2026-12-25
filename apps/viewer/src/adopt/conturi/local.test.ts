import { afterEach, describe, expect, it, vi } from 'vitest';
import { askPersist, defaultStore, memoryStore } from './local';
import { projectFromView } from './core';

const p = (title: string) => projectFromView({ title, place: 'cluj-napoca', view: null, theme: null, modules: [] });
afterEach(() => { vi.unstubAllGlobals(); });

describe('the projects kept in this browser', () => {
  it('keeps, lists newest first and removes', async () => {
    const s = memoryStore();
    const a = await s.put(p('A')); await new Promise((r) => setTimeout(r, 5)); const b = await s.put(p('B'));
    expect((await s.list()).map((x) => x.title)).toEqual(['B', 'A']);
    await s.remove(a.id);
    expect((await s.list()).map((x) => x.id)).toEqual([b.id]);
  });
  it('falls back to memory without IndexedDB', async () => {
    vi.stubGlobal('indexedDB', undefined);
    const s = defaultStore();
    await s.put(p('A'));
    expect((await s.list())).toHaveLength(1);
  });
  it('asks the browser to keep the storage and reports what it said; null when it cannot ask', async () => {
    vi.stubGlobal('navigator', { storage: { persisted: async () => false, persist: async () => true } });
    expect(await askPersist()).toBe(true);
    vi.stubGlobal('navigator', { storage: { persisted: async () => true, persist: async () => false } });
    expect(await askPersist()).toBe(true); // already kept
    vi.stubGlobal('navigator', {});
    expect(await askPersist()).toBeNull();
  });
});
