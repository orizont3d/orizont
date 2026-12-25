// The pastels per building and the grid per building.
import { describe, expect, it } from 'vitest';
import { CLUJ_PASTELS, pastelOf, pastelWins, storeyOf } from './building-pastel';

describe('the pastels per building', () => {
  it('stable by the seed, spread over the whole list', () => {
    expect(pastelOf(0.42, CLUJ_PASTELS)).toBe(pastelOf(0.42, CLUJ_PASTELS));
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) seen.add(pastelOf(i * 0.0137 + 0.003, CLUJ_PASTELS)!);
    expect(seen.size).toBe(CLUJ_PASTELS.length);
    expect(pastelOf(0.3, [])).toBeNull();
  });
  it('the type mix\'s decorative plaster no longer hides them; the data, glass and churches keep their own', () => {
    const base = { enabled: true, colors: 8, tagged: false, glass: false, worship: false, dataColour: false };
    expect(pastelWins(base)).toBe(true); // (a decorative plaster is not an argument: it gives way)
    expect(pastelWins({ ...base, tagged: true })).toBe(false);
    expect(pastelWins({ ...base, dataColour: true })).toBe(false);
    expect(pastelWins({ ...base, glass: true })).toBe(false);
    expect(pastelWins({ ...base, worship: true })).toBe(false);
    expect(pastelWins({ ...base, enabled: false })).toBe(false);
    expect(pastelWins({ ...base, colors: 0 })).toBe(false);
  });
  it('the photo palette is not one beige: hues and lightness apart', () => {
    const hsl = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return { l: (mx + mn) / 2, s: mx - mn }; };
    const sat = CLUJ_PASTELS.map((c) => hsl(c).s);
    expect(Math.max(...sat) - Math.min(...sat)).toBeGreaterThan(0.2);
  });
});

describe('the window grid per building (fx.windows.vary)', () => {
  it('vary 0: as before (0 = the shader\'s one storey); a recorded storey always wins', () => {
    expect(storeyOf({ recorded: 0, base: 3.7, seed: 0.5, historic: false, vary: 0 })).toBe(0);
    expect(storeyOf({ recorded: 3.1, base: 3.7, seed: 0.5, historic: true, vary: 1 })).toBe(3.1);
  });
  it('vary 1: storeys within +-18 %, the old buildings taller, always above the shader\'s 2.2 m gate', () => {
    const hs = Array.from({ length: 100 }, (_, i) => storeyOf({ recorded: 0, base: 3.7, seed: i * 0.071, historic: false, vary: 1 }));
    expect(Math.min(...hs)).toBeGreaterThanOrEqual(3.7 * 0.82 - 1e-9); expect(Math.max(...hs)).toBeLessThanOrEqual(3.7 * 1.18 + 1e-9);
    expect(new Set(hs.map((h) => h.toFixed(2))).size).toBeGreaterThan(20);
    expect(storeyOf({ recorded: 0, base: 3.7, seed: 0.2, historic: true, vary: 1 })).toBeCloseTo(storeyOf({ recorded: 0, base: 3.7, seed: 0.2, historic: false, vary: 1 }) * 1.12);
    expect(Math.min(...hs)).toBeGreaterThan(2.2);
  });
});
