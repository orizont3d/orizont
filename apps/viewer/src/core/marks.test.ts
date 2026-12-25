// The numbered marks' bus and the text without its buttons.
import { describe, expect, it } from 'vitest';
import { markNow, onMark, plainMarks, setMark } from './marks';
import { stepName } from './stories';
import { storyFx } from './story-fx';

describe('numbered marks', () => {
  it('tells every listener the number lit, once per change', () => {
    const seen: (number | null)[] = [];
    const off = onMark((n) => seen.push(n));
    setMark(2); setMark(2); setMark(null);
    off(); setMark(3);
    expect(seen).toEqual([2, null]);
    expect(markNow()).toBe(3);
    setMark(null);
  });
  it('keeps the numbers as (n) in a subtitle and drops them from a short name', () => {
    expect(plainMarks('Gara [1], apoi Piata Unirii [2].')).toBe('Gara (1), apoi Piata Unirii (2).');
    expect(stepName({ cam: [0, 0, 1, 0, 0], duration: 1, text: { ro: 'Gara [1] si centrul', en: '' } }, 'ro')).toBe('Gara si centrul');
  });
  it('numbers the callout on the map and carries its number', () => {
    const fc = storyFx({ cam: [0, 0, 1, 0, 0], duration: 1, text: { ro: '', en: '' }, annotations: [{ at: [23.58, 46.77], label: { ro: 'Gara', en: 'Station' }, n: 1 }, { at: [23.59, 46.77], label: { ro: 'x', en: 'x' } }] }, 'en', (t) => t);
    expect(fc.features.map((f) => [f.properties?.n, f.properties?.label])).toEqual([[1, '1 · Station'], [null, 'x']]);
  });
});
