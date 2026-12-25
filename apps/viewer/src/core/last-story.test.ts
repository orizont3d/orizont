import { describe, expect, it } from 'vitest';
import { edgeChipsShown } from './edge-chips';
import { LAST_STORY_KEY, readLastStory, saveLastStory } from './last-story';

describe('the last story opened (3.12)', () => {
  it('is kept and read back', () => {
    const o: Record<string, string> = {};
    saveLastStory('05-vederea-cluj', { setItem: (k, v) => { o[k] = v; } });
    expect(o[LAST_STORY_KEY]).toBe('05-vederea-cluj');
    expect(readLastStory({ getItem: (k) => o[k] ?? null })).toBe('05-vederea-cluj');
  });
  it('survives storage that throws or is missing', () => {
    const bad = { getItem: () => { throw new Error('off'); }, setItem: () => { throw new Error('off'); } };
    expect(readLastStory(bad)).toBeNull();
    expect(() => saveLastStory('x', bad)).not.toThrow();
    expect(readLastStory(null)).toBeNull();
  });
});

describe('the chips of the places next door (3.12)', () => {
  it('show on a city view, not on the globe, not on a country, not with no camera', () => {
    expect(edgeChipsShown(12, false)).toBe(true);
    expect(edgeChipsShown(12, true)).toBe(false);
    expect(edgeChipsShown(2, false)).toBe(false);
    expect(edgeChipsShown(14, false)).toBe(false);
    expect(edgeChipsShown(undefined, false)).toBe(false);
  });
});
