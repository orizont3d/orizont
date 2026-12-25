import { describe, expect, it } from 'vitest';
import { FILM_LENS, fringeAt, grainFrame } from './film-lens';
import { fxDefaults } from '../core/fx';

describe('The lens and the film', () => {
  it('is off by default', () => { expect(fxDefaults().filmLens.enabled).toBe(false); });
  it('has no fringe at the centre, the most at the corners, pointing outwards', () => {
    expect(fringeAt(FILM_LENS, 0.5, 0.5)).toEqual([0, 0]);
    const corner = fringeAt(FILM_LENS, 1, 1), mid = fringeAt(FILM_LENS, 0.75, 0.75);
    expect(corner[0]).toBeGreaterThan(mid[0]); expect(corner[0]).toBeGreaterThan(0);
    expect(fringeAt(FILM_LENS, 0, 0)[0]).toBeLessThan(0);
  });
  it('seeds the grain on the clip clock, still under reduced motion', () => {
    expect(grainFrame(FILM_LENS, 1.0)).toBe(24);
    expect(grainFrame(FILM_LENS, 1.0)).toBe(grainFrame(FILM_LENS, 1.0));
    expect(grainFrame(FILM_LENS, 1.02)).toBe(24);
    expect(grainFrame(FILM_LENS, 7.3, true)).toBe(0);
  });
});
