// A unit's colour depends on the place's whole list, not the subset drawn; both ramps keep 4.5:1 on their card.
import { describe, expect, it } from 'vitest';
import { contrast } from '../ui/data-story/common';
import { cardOpaque } from '../ui/data-story/camps';
import { UNIT_DARK, UNIT_LIGHT, unitColourNote, unitColours, unitOrder } from './unit-colour';

describe('the fixed colour per unit', () => {
  it('eight distinct hues in each ramp, each 4.5:1 on its card', () => {
    for (const [ramp, dark] of [[UNIT_DARK, true], [UNIT_LIGHT, false]] as const) {
      expect(new Set(ramp).size).toBe(8);
      for (const c of ramp) expect(contrast(c, cardOpaque(dark)), c).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('the order is by id, numeric-aware, and without repeats', () => {
    expect(unitOrder(['u10', 'u2', 'u1', 'u2'])).toEqual(['u1', 'u2', 'u10']);
  });
  it('a unit keeps its colour whatever order the list comes in', () => {
    const a = unitColours(['b', 'a', 'c'], true), b = unitColours(['c', 'b', 'a'], true);
    for (const id of ['a', 'b', 'c']) expect(a.get(id)).toBe(b.get(id));
    expect(a.get('a')).toBe(UNIT_DARK[0]);
  });
  it('more than eight units: the hues repeat, the note says the name is written', () => {
    const ids = Array.from({ length: 10 }, (_, i) => `n${String(i).padStart(2, '0')}`);
    const m = unitColours(ids, false);
    expect(m.get('n08')).toBe(m.get('n00'));
    expect(unitColourNote(10, 'en')).toContain('name is always written');
    expect(unitColourNote(8, 'ro')).not.toContain('repetă');
  });
});
