import { describe, expect, it } from 'vitest';
import { legendSource, tickStops } from './legend-card';

describe('the legend as a card (element 1)', () => {
  it('names each source once, then the year the data was read', () => {
    const osm = { text: 'OpenStreetMap', license: 'ODbL-1.0' };
    expect(legendSource([osm, { text: 'GHSL', license: 'CC BY 4.0' }, osm, undefined], '2026-10-13T10:00:00Z')).toBe('OpenStreetMap, GHSL, 2026');
    expect(legendSource([osm])).toBe('OpenStreetMap');
    expect(legendSource([], 'unknown')).toBe('');
  });

  it('spreads the ticks evenly over the ramp', () => {
    expect(tickStops(3)).toEqual([0, 0.5, 1]);
    expect(tickStops(1)).toEqual([0]);
  });
});
