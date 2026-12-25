// Ghost buildings: off = one layer as before; on = known heights only in the main layer, the unknown ones as a
// see-through volume and a dashed footprint, and the legend says so.
import { describe, expect, it } from 'vitest';
import cladiri3d from '../../../../modules/cladiri-3d/index.ts';
import { resolveTheme } from './config';
import { deepMerge } from './fx';
import type { Theme } from './types';

describe('ghost buildings', () => {
  const base = resolveTheme('civic');
  const on = deepMerge(base, { fx: { ghost: { enabled: true } } }) as Theme;
  it('changes nothing while off', () => {
    const l = cladiri3d.layers(base);
    expect(l.map((x) => x.id)).toEqual(['cladiri-3d']);
    expect('filter' in l[0]).toBe(false);
  });
  it('splits known and unknown heights when on', () => {
    const l = cladiri3d.layers(on);
    expect(l.map((x) => x.id)).toEqual(['cladiri-3d', 'cladiri-3d-ghost', 'cladiri-3d-ghost-edge']);
    expect((l[0] as { filter?: unknown }).filter).toEqual(['!=', ['get', 'h'], null]);
    expect((l[1] as { filter?: unknown }).filter).toEqual(['==', ['get', 'h'], null]);
    expect((l[1] as { paint: Record<string, unknown> }).paint['fill-extrusion-opacity']).toBe(0.18);
    expect(cladiri3d.legend(on).at(-1)?.kind).toBe('dashed');
  });
});

describe('contact shadow', () => {
  it('is absent by default and sits under the buildings when set; macheta has it', () => {
    expect(cladiri3d.layers(resolveTheme('civic')).some((l) => l.id === 'cladiri-3d-contact')).toBe(false);
    const l = cladiri3d.layers(resolveTheme('macheta'));
    expect(l[0].id).toBe('cladiri-3d-contact'); expect(l[1].id).toBe('cladiri-3d');
    expect((l[0] as { paint: Record<string, unknown> }).paint['line-opacity']).toBe(0.35);
  });
});

