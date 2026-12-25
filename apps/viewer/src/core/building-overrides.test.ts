import { describe, expect, it } from 'vitest';
import { overrideOf, patchedProperties, setBuildingOverrides } from './building-overrides';

describe('building overrides', () => {
  it('patches the height and the roof of a checked building, leaves the others', () => {
    setBuildingOverrides({ a: { h: 4, roof: 'flat' }, c: { h: 5.2, base: 4.6 } });
    const p = patchedProperties({ id: 'a', h: 9, roof: 'gabled', roof_h: 2 } as Record<string, unknown>);
    expect(p).toMatchObject({ h: 4, roof: 'flat', h_src: 'checked' });
    expect(p).not.toHaveProperty('roof_h');
    const q = { id: 'b', h: 9 };
    expect(patchedProperties(q)).toBe(q);
    expect(overrideOf('c')?.base).toBe(4.6);
  });
  it('reports a change only when the list changes', () => {
    expect(setBuildingOverrides({ a: { h: 4, roof: 'flat' }, c: { h: 5.2, base: 4.6 } })).toBe(false);
    expect(setBuildingOverrides({})).toBe(true);
  });
});
