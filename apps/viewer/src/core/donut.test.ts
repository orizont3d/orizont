import { describe, expect, it } from 'vitest';
import { donutArcs, donutImageExpr, nameHex, parseDonut } from './donut';

describe('cluster rings', () => {
  it('names a ring by its colours and shares, and reads the name back', () => {
    const expr = donutImageExpr('#0B1220', [{ field: 'food', color: '#F2994A' }, { field: 'shop', color: '#4a90d9' }]);
    expect(expr[0]).toBe('concat');
    expect(expr.slice(1, 3)).toEqual(['od-donut:', '0b1220']);
    const d = parseDonut('od-donut:0b1220:f2994a=5:4a90d9=15:8a8f98=0');
    expect(d).toEqual({ bg: '#0b1220', parts: [{ color: '#f2994a', share: 0.25 }, { color: '#4a90d9', share: 0.75 }] });
  });

  it('names a ring readable whatever form the theme colour takes (the panels are rgba)', () => {
    expect(nameHex('rgba(10, 12, 18, 0.82)')).toBe('0a0c12');
    expect(nameHex('#FFF')).toBe('fff');
    expect(nameHex('#0b1220cc')).toBe('0b1220');
    const expr = donutImageExpr('rgba(4, 14, 20, 0.82)', [{ field: 'food', color: '#f2994a' }]);
    expect(parseDonut(`${expr[1]}${expr[2]}:f2994a=20`)).toEqual({ bg: '#040e14', parts: [{ color: '#f2994a', share: 1 }] });
  });

  it('refuses names that are not rings or are broken', () => {
    expect(parseDonut('grp-food-civic')).toBeNull();
    expect(parseDonut('od-donut:zz:f2994a=5')).toBeNull();
    expect(parseDonut('od-donut:000:f2994a=x')).toBeNull();
  });

  it('closes the circle from 12 o clock even when the rounded shares do not add up', () => {
    const arcs = donutArcs({ bg: '#000', parts: [{ color: '#a00', share: 0.35 }, { color: '#0a0', share: 0.35 }, { color: '#00a', share: 0.35 }] });
    expect(arcs[0].from).toBeCloseTo(-Math.PI / 2);
    expect(arcs[2].to).toBeCloseTo((3 * Math.PI) / 2);
    expect(donutArcs({ bg: '#000', parts: [] })).toEqual([]);
  });
});
