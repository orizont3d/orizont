import { describe, expect, it } from 'vitest';
import { styleLabelClasses } from '../map/label-classes';
import { resolveTheme } from './config';

describe('the names in classes', () => {
  it('styles the peaks and the places, leaves the rest', () => {
    const set: string[] = [];
    const m = {
      getStyle: () => ({ layers: [{ id: 'peak', type: 'symbol', 'source-layer': 'mountain_peak' }, { id: 'pl', type: 'symbol', 'source-layer': 'place' }, { id: 'road', type: 'symbol', 'source-layer': 'transportation_name' }] }),
      setLayoutProperty: (id: string, p: string) => set.push(`${id}:${p}`),
      setPaintProperty: (id: string, p: string) => set.push(`${id}:${p}`),
    };
    styleLabelClasses(m as never, resolveTheme('civic'));
    expect(set).toContain('peak:text-font');
    expect(set).toContain('pl:text-transform');
    expect(set.some((x) => x.startsWith('road:'))).toBe(false);
  });
});
