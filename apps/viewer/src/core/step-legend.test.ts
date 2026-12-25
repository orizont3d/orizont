import { describe, expect, it } from 'vitest';
import { stepLegendItems, stepLegendOf } from './step-legend';

describe('a step\'s legend', () => {
  const items = (id: string) => (id === 'a' ? [{ label: { ro: 'A', en: 'A' }, color: '#111', kind: 'fill' }, { label: { ro: 'B', en: 'B' }, color: '#222' }, { label: { ro: 'lung', en: 'long' }, color: '#333' }] : []);
  it('takes the modules\' items up to max, then its own lines', () => {
    const rows = stepLegendItems({ modules: ['a'], max: 2, extra: [{ label: { ro: 'marimea = semnaturi', en: 'size = signatures' }, kind: 'size' }] }, items, 'en');
    expect(rows.map((r) => r.label)).toEqual(['A', 'B', 'size = signatures']);
  });
  it('is read from fx and absent otherwise', () => {
    expect(stepLegendOf({ stepLegend: { modules: ['a'] } })).toEqual({ modules: ['a'] });
    expect(stepLegendOf({})).toBeNull();
    expect(stepLegendOf(undefined)).toBeNull();
  });
});
