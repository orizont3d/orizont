// Finish F8: a label keeps a wider halo of its own and gets the least one otherwise.
import { describe, expect, it } from 'vitest';
import { haloFor } from './label-halo';

describe('the adaptive label halo', () => {
  it('keeps a wider halo, raises a thin or missing one', () => {
    expect(haloFor(2, 1.4)).toBeNull();
    expect(haloFor(1.4, 1.4)).toBeNull();
    expect(haloFor(0.5, 1.4)).toBe(1.4);
    expect(haloFor(undefined, 1.4)).toBe(1.4);
    expect(haloFor(['interpolate', ['linear'], ['zoom'], 10, 1, 16, 2], 1.4)).toBe(1.4);
  });
});
