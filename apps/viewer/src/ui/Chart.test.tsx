import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Chart, curveAt } from './Chart';
import type { Series } from '@orizont3d/data/manifest';

const base = { id: 's', label: { en: 'Trips', ro: 'Calatorii' }, note: { en: 'one week', ro: 'o saptamana' }, unit: 'k' };
const kinds: Series[] = [
  { ...base, kind: 'categories', x: ['bus', 'tram'], values: [3, 1] },
  { ...base, kind: 'years', x: [2020, 2021, 2022], values: [1, 2, 4] },
  { ...base, kind: 'hours', x: Array.from({ length: 24 }, (_, i) => i), values: Array.from({ length: 24 }, (_, i) => i) },
];

describe('Chart', () => {
  for (const s of kinds) {
    it(`${s.kind}: one caption with the label and the note, one image read by its text`, () => {
      const html = renderToStaticMarkup(<Chart series={s} lang="en" hour={12} />);
      expect(html.match(/<figcaption>/g)).toHaveLength(1);
      expect(html).toContain('Trips</span><small class="mono muted"> · one week</small>');
      expect(html.match(/<svg /g)).toHaveLength(1);
      // The image is named by its title and description, one tab stop, a live region for the value stepped to.
      expect(html).toMatch(/role="img" aria-labelledby="[^"]+-t [^"]+-d" tabindex="0"/);
      expect(html).toMatch(/<desc id="[^"]+">Trips: /);
      expect(html).toContain('aria-live="polite"');
    });
  }
});

describe('Chart with a norm', () => {
  it('categories: the lit category in the accent, the others plain', () => {
    const html = renderToStaticMarkup(<Chart series={{ ...base, kind: 'categories', x: ['road', 'rail'], values: [3, 1], lit: ['rail'] }} lang="en" />);
    expect(html.match(/class="bar accent"/g)).toHaveLength(1);
    expect(html.match(/class="bar"/g)).toHaveLength(1);
  });

  it('categories with an ink: the muted bars at.55 over a full fill, the lit one named in the text', () => {
    const html = renderToStaticMarkup(<Chart series={{ ...base, kind: 'categories', x: ['Oct', 'Nov'], values: [91, 54], lit: ['Nov'], ink: '#ff9f43' }} lang="en" />);
    expect(html.match(/fill-opacity:1/g)).toHaveLength(2);
    expect(html).toContain('opacity="0.55"');
    expect(html).not.toContain('opacity="0.4"');
    expect(html).toMatch(/<desc[^>]*>[^<]*; highlighted: Nov\./);
  });

  it('draws the reference as a line and says it in the text', () => {
    const s: Series = { ...base, kind: 'hours', x: Array.from({ length: 24 }, (_, i) => i), values: Array.from({ length: 24 }, () => 3), ref: { value: 15, label: { en: 'WHO 24-hour guideline (2021)', ro: 'ghidul OMS' } } };
    const html = renderToStaticMarkup(<Chart series={s} lang="en" />);
    expect(html).toContain('WHO 24-hour guideline (2021) · 15 k');
    expect(html).toMatch(/<desc[^>]*>Trips: [^<]*; WHO 24-hour guideline \(2021\): 15 k/);
  });
});

describe('the hourly label at the cursor', () => {
  const s: Series = { ...base, unit: 'kWh', kind: 'hours', x: Array.from({ length: 24 }, (_, i) => i), values: Array.from({ length: 24 }, (_, i) => (i >= 7 && i <= 16 ? 100 - Math.abs(12 - i) * 15 : 0)) };
  it('the value under the cursor, with its unit, as the line draws it', () => {
    expect(curveAt(s.values as number[], 14.5)).toBe(62.5);
    const html = renderToStaticMarkup(<Chart series={s} lang="en" hour={14.5} />);
    expect(html).toContain('>62.5 kWh</text>');
  });
  it('the peak muted while the cursor runs, hidden when the two would meet', () => {
    expect(renderToStaticMarkup(<Chart series={s} lang="en" hour={17} />)).toMatch(/class="chart-text muted"[^>]*>100 kWh/);
    expect(renderToStaticMarkup(<Chart series={s} lang="en" hour={12} />)).not.toMatch(/muted"[^>]*>100 kWh/);
  });
});
