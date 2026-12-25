import { describe, expect, it } from 'vitest';
import { summaryLine } from './format';
import type { Place, Theme } from '../core/types';

const place = { name: { ro: 'Cluj-Napoca', en: 'Cluj-Napoca' } } as Place;
const theme = { name: { ro: 'noapte', en: 'night' } } as Theme;

describe('summaryLine', () => {
  it('one layer, many layers, both languages', () => {
    expect(summaryLine(place, theme, 1, 'en')).toBe('Cluj-Napoca, night theme. 1 active layer.');
    expect(summaryLine(place, theme, 3, 'ro')).toBe('Cluj-Napoca, tema noapte. 3 straturi active.');
  });
});
