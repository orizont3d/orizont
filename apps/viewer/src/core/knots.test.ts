import { describe, expect, it } from 'vitest';
import { hoverKnot, knotParts, onKnotHover, summaryUrl, type Knot } from './knots';

const k = { id: 1, name: 'Centru', n: 10, kinds: 2, dominant: 'shop', area_ha: 1, per_ha: 10, stable: true, centre: [23.59, 46.77], groups: { food: 2, shop: 8, health: 0 } } as Knot;

describe('the knots of story 4', () => {
  it('splits a knot into its kinds in the legend order, shares adding up to one', () => {
    expect(knotParts(k, ['food', 'shop', 'health'])).toEqual([{ group: 'food', share: 0.2 }, { group: 'shop', share: 0.8 }]);
  });
  it('finds the summary next to the outlines', () => {
    expect(summaryUrl('data/cluj-napoca/knots.geojson')).toBe('data/cluj-napoca/knots.json');
  });
  it('tells every listener which knot is lit, once per change', () => {
    const seen: (number | null)[] = [];
    const off = onKnotHover((id) => seen.push(id));
    hoverKnot(3); hoverKnot(3); hoverKnot(null);
    off(); hoverKnot(4);
    expect(seen).toEqual([3, null]);
  });
});
