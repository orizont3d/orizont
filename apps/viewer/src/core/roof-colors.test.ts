// The coloured roofs' style values, evaluated with MapLibre's own expression engine.
import { expression } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vitest';
import { INFERRED_GABLE_H, UNKNOWN_H } from './building-look';
import { picked, ROOF_COLORS, roofCapStyle, roofColorsLook } from './roof-colors';

const evalOf = (e: unknown, type: 'color' | 'number' | 'boolean') => {
  const r = expression.createExpression(e, { type, 'property-type': 'data-driven', expression: { interpolated: false, parameters: ['zoom', 'feature'] } } as never);
  if (r.result !== 'success') throw new Error(JSON.stringify(r.value));
  return (props: Record<string, unknown>) => r.value.evaluate({ zoom: 16 } as never, { type: 'Polygon', properties: props } as never);
};
// a literal colour comes back as written (the style coerces it later)
const hex = (c: unknown) => String(c).toLowerCase();
const ids = Array.from({ length: 16 }, (_, i) => `ov/0000-${i.toString(16)}`);

describe('Coloured roofs', () => {
  it('off by default, the look merged over the defaults', () => {
    expect(ROOF_COLORS.enabled).toBe(false);
    expect(roofColorsLook({ roofColors: { enabled: true, share: 0.5 } }).color).toBe(ROOF_COLORS.color);
    expect(roofColorsLook(undefined).enabled).toBe(false);
  });
  it('a quarter of the roofs orange, the rest cream, by the id\'s last digit, as the TS pick says', () => {
    const s = roofCapStyle(ROOF_COLORS, 0, false), col = evalOf(s.color, 'color');
    const orange = ids.filter((id) => hex(col({ id }) as never) === ROOF_COLORS.color);
    expect(orange.length).toBe(4);
    for (const id of ids) expect(hex(col({ id }) as never) === ROOF_COLORS.color).toBe(picked(id, ROOF_COLORS.share));
    expect(hex(col({}) as never)).toBe(ROOF_COLORS.rest);
  });
  it('a landmark keeps its own colour', () => {
    const s = roofCapStyle({ ...ROOF_COLORS, landmarks: { 'ov/x-0': '#2a6f97' } }, 0, false);
    expect(hex(evalOf(s.color, 'color')({ id: 'ov/x-0' }) as never)).toBe('#2a6f97');
  });
  it('the glass buildings and the drawn pitched roofs are left out; the unknown heights by choice', () => {
    const f = evalOf(roofCapStyle(ROOF_COLORS, 25.6, true).filter, 'boolean');
    expect(f({ h: 30 })).toBe(false);
    expect(f({ h: 12 })).toBe(true);
    expect(f({ h: 12, roof: 'gabled' })).toBe(false);
    expect(f({ h: null })).toBe(true);
    expect(evalOf(roofCapStyle({ ...ROOF_COLORS, unknown: false }, 0, false).filter, 'boolean')({ h: null })).toBe(false);
  });
  it('the cap sits on the walls\' top, `cap` metres thick', () => {
    const s = roofCapStyle(ROOF_COLORS, 0, false), b = evalOf(s.base, 'number'), h = evalOf(s.height, 'number');
    expect(b({ h: 14 })).toBe(14);
    expect(b({})).toBe(UNKNOWN_H);
    expect(b({ roof: 'gabled', roof_src: 'inferred' })).toBe(INFERRED_GABLE_H);
    expect(h({ h: 14 })).toBeCloseTo(14 + ROOF_COLORS.cap);
  });
  it('the green roofs alone in the overview: flat or 0.05 ha and more, in green; nothing else capped', () => {
    const look = { ...ROOF_COLORS, green: '#6fdc4f', greenOnly: true };
    const s = roofCapStyle(look, 0, false), f = evalOf(s.filter, 'boolean'), col = evalOf(s.color, 'color');
    expect(f({ roof: 'flat', h: 12 })).toBe(true);
    expect(f({ fp_ha: 0.08, h: 12 })).toBe(true);
    expect(f({ roof: 'gabled', fp_ha: 0.01, h: 8 })).toBe(false);
    expect(hex(col({ roof: 'flat' }) as never)).toBe('#6fdc4f');
    expect(hex(evalOf(roofCapStyle({ ...look, greenOnly: false }, 0, false).color, 'color')({ roof: 'gabled', fp_ha: 0.01 }) as never)).not.toBe('#6fdc4f');
  });
});
