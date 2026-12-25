// The spans chart draws a bar a span, the lit one in the accent with its years, on a time line.
import { describe, expect, it } from 'vitest';
import { chronologySeries } from '../core/chronology';
import { svgOf } from './chart-image';

const series = chronologySeries([
  { id: 'claudiopolis-1617', label: { ro: 'Claudiopolis', en: 'Claudiopolis' }, from: 1617, to: 1617 },
  { id: 'ah-75k', label: { ro: 'Foaia 1:75.000', en: 'The 1:75,000 sheet' }, from: 1877, to: 1914 },
  { id: 'today', label: { ro: 'Azi', en: 'Today' }, from: 2026, to: 2026 },
]);
describe('the spans chart', () => {
  it('a bar a span, the lit one in the accent with its years', () => {
    const svg = svgOf({ ...series, cursor: 1 }, 'en');
    expect(svg).toContain('<svg');
    expect((svg.match(/class="bar"/g) ?? []).length).toBe(2);
    expect((svg.match(/class="bar accent"/g) ?? []).length).toBe(1);
    expect(svg).toContain('The 1:75,000 sheet · 1877-1914');
    expect(svg).not.toContain('Today · 2026');
  });
  it('none lit without a cursor', () => {
    expect(svgOf(series, 'ro')).not.toContain('bar accent');
  });
});
