import { describe, expect, it } from 'vitest';
import { guardStats, unreadView } from './view-count';

describe('null over wrong for the visible area', () => {
  it('a view with nothing counted but data in the place is unread', () => {
    expect(unreadView(0, 7867)).toBe(true);
    expect(unreadView(12, 7867)).toBe(false);
    expect(unreadView(0, 0)).toBe(false);
    expect(unreadView(0, undefined)).toBe(false);
  });
  it('turns the zero counts into unknown, keeps the rest', () => {
    const s = guardStats([{ label: { ro: 'a', en: 'a' }, value: 0 }, { label: { ro: 'b', en: 'b' }, value: 10, unit: 'm' }], true);
    expect(s[0].value).toBeNull();
    expect(s[1].value).toBe(10);
    expect(guardStats(s, false)).toBe(s);
  });
});
