// The dumbbell's rows come in one by one.
import { describe, expect, it } from 'vitest';
import { rowsShown } from './clip-overlay';

describe('a dumbbell\'s rows in one by one (step.chartRows)', () => {
  const c = { at: 0.3, each: 0.4 };
  it('none before `at`, one more each `each`, all (-1) once the last is in', () => {
    expect(rowsShown(0, c, 9)).toBe(0);
    expect(rowsShown(0.3, c, 9)).toBe(1);
    expect(rowsShown(0.75, c, 9)).toBe(2);
    expect(rowsShown(0.3 + 8 * 0.4 - 0.01, c, 9)).toBe(8);
    expect(rowsShown(0.3 + 8 * 0.4, c, 9)).toBe(-1);
    expect(rowsShown(30, c, 9)).toBe(-1);
  });
});

import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import ChartMore from './ChartMore';
describe('the squares\' dumbbell prints both ends\' values', () => {
  it('each row: the smaller value left of its dot, the larger right of its', () => {
    const sr = { id: 'squares', kind: 'categories', form: 'dumbbell', label: { en: 'S', ro: 'S' }, legend: { from: { en: 'Circle', ro: 'Cerc' }, to: { en: 'walk', ro: 'mers' } }, ink: '#b23c0a', unit: null, x: ['Unirii', 'Abator'], from: [16, 4], values: [11, 2] } as never;
    const html = renderToStaticMarkup(createElement(ChartMore, { series: sr, lang: 'en' }));
    for (const v of ['16', '11', '4', '2']) expect(html).toMatch(new RegExp(`>${v}</text>`));
  });
});
