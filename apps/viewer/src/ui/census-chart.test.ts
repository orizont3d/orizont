// The census chart's drawing: dots only (no line, no area), 2011 and 2021 in the accent, the note in the
// image (the clip draws the SVG alone), the values table for a screen reader, nothing animated.
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import ChartMore from './ChartMore';
import { svgOf } from './chart-image';
import type { Series } from '@orizont3d/data/manifest';

const s: Series = {
  id: 'population_censuses', kind: 'years', form: 'census', unit: null,
  label: { ro: 'Populația la recensăminte (INS)', en: 'The population at each census (INS)' },
  note: { ro: '*2011 populație stabilă, 2021 rezidentă', en: '*2011 stable, 2021 resident population' },
  x: [1992, 2002, 2011, 2021], values: [null, 100, 200, 300], lit: [2011, 2021], star: [2021],
};

describe('the census chart drawing', () => {
  it('a dot per traced census, the lit ones filled in the accent, no line or area between them', () => {
    const svg = svgOf(s, 'en');
    expect((svg.match(/<circle/g) ?? []).length).toBe(3);
    expect((svg.match(/class="bar accent"/g) ?? []).length).toBe(2);
    expect((svg.match(/class="dot-old"/g) ?? []).length).toBe(1);
    expect(svg).not.toMatch(/<path/);
    expect(svg).toContain('300*');
    expect(svg).toContain('*2011 stable, 2021 resident population');
    expect(svg).not.toContain('>1992<');
    expect(svg).not.toMatch(/animate|transition/);
  });
  it('the Landsat mark, when the clip sets one', () => {
    expect(svgOf({ ...s, mark: { x: 2025, label: 'Landsat · 2025' } }, 'en')).toContain('Landsat · 2025');
    expect(svgOf(s, 'en')).not.toContain('Landsat');
  });
  it('every census in the values table, "-" where untraced, the note in its foot; the label says the values', () => {
    const html = renderToStaticMarkup(createElement(ChartMore, { series: s, lang: 'ro' }));
    expect(html).toContain('<table class="visually-hidden">');
    expect(html).toContain('<th scope="row">1992</th><td>-</td>');
    expect(html).toContain('<th scope="row">2021</th><td>300*</td>');
    expect(html).toContain('<tfoot><tr><td colSpan="2">*2011 populație stabilă, 2021 rezidentă</td></tr></tfoot>');
    expect(html).toMatch(/aria-label="Populația la recensăminte \(INS\): 1992 -, 2002 100, 2011 200, 2021 300\*\. \*2011 populație stabilă, 2021 rezidentă"/);
  });
});
