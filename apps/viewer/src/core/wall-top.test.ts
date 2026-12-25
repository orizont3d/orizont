// The walls (and their edges) end at the eave of a drawn roof, as the extrusion does.
import { describe, expect, it } from 'vitest';
import { INFERRED_GABLE_H, UNKNOWN_H, wallTopOf } from './building-look';

describe('where the walls end', () => {
  it('a known height with a drawn roof: the eave; without a roof: the height', () => {
    expect(wallTopOf({ h: 10, roof: 'gabled', roof_h: 3 }, true)).toBe(7);
    expect(wallTopOf({ h: 10 }, true)).toBe(10);
    expect(wallTopOf({ h: 10, roof: 'flat' }, true)).toBe(10);
  });
  it('an inferred gable of unknown height: the rule\'s two storeys less the roof, at most half', () => {
    expect(wallTopOf({ roof: 'gabled', roof_src: 'inferred', roof_h: 2 }, true)).toBeCloseTo(INFERRED_GABLE_H - 2, 9);
    expect(wallTopOf({ roof: 'gabled', roof_src: 'inferred', roof_h: 9 }, true)).toBeCloseTo(INFERRED_GABLE_H / 2, 9);
  });
  it('roofs off: the whole prism as before; never under the base', () => {
    expect(wallTopOf({ h: 10, roof: 'gabled', roof_h: 3 }, false)).toBe(10);
    expect(wallTopOf({}, false)).toBe(UNKNOWN_H);
    expect(wallTopOf({ h: 4, roof: 'gabled', roof_h: 3, base: 3 }, true)).toBe(3);
  });
});
