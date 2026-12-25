import { describe, expect, it } from 'vitest';
import { dayLabel, STACK, stackLayout, subtitleAt } from './stack916';

describe('the split 9:16 export', () => {
  it('lays a full-width 16:9 map band and a panel under it in 1080 x 1920', () => {
    const l = stackLayout(1080, 1920, STACK);
    expect(l.map.w).toBe(1080);
    expect(l.map.h).toBe(608);
    expect(l.panel.y).toBe(l.map.y + l.map.h);
    expect(l.panel.y + l.panel.h).toBe(1920);
    expect(l.label.h).toBe(l.map.y);
  });

  it('reads the hook word by word, the current word last, a window of six', () => {
    const text = 'unu doi trei patru cinci sase sapte opt';
    expect(subtitleAt(text, 0, STACK)).toEqual({ words: ['unu'], current: 0 });
    const mid = subtitleAt(text, 1, STACK);
    expect(mid.words[mid.current]).toBe('trei');
    const late = subtitleAt(text, 10, STACK);
    expect(late.words).toEqual(['trei', 'patru', 'cinci', 'sase', 'sapte', 'opt']);
    expect(late.current).toBe(5);
    expect(subtitleAt('', 1, STACK).words).toEqual([]);
  });

  it('names the day in the series', () => {
    expect(dayLabel(7, 'en')).toBe('Day 7/30');
    expect(dayLabel(7, 'ro')).toBe('Ziua 7/30');
  });
});
