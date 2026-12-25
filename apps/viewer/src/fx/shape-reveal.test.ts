import { describe, expect, it } from 'vitest';
import { SHAPE_REVEAL, revealAt, scaleRing, shapeRevealAt } from './shape-reveal';
import { fxDefaults } from '../core/fx';

const on = { ...SHAPE_REVEAL, enabled: true, src: 'x.geojson' };

describe('The reveal through a shape', () => {
  it('is off by default', () => { expect(fxDefaults().shapeReveal.enabled).toBe(false); expect(revealAt(SHAPE_REVEAL, 0)).toBeNull(); });
  it('starts as the shape itself under a full veil, opens wider, then is gone', () => {
    expect(revealAt(on, 0)).toEqual({ scale: 1, opacity: on.opacity });
    const mid = revealAt(on, 1.0)!, late = revealAt(on, 1.6)!;
    expect(mid.scale).toBeGreaterThan(1); expect(late.scale).toBeGreaterThan(mid.scale);
    expect(late.opacity).toBeLessThan(mid.opacity);
    expect(revealAt(on, 1.8)).toBeNull();
  });
  it('does not grow under reduced motion, only fades', () => {
    expect(revealAt(on, 1.0, true)!.scale).toBe(1);
    expect(revealAt(on, 1.0, true)!.opacity).toBeLessThan(on.opacity);
  });
  it('scales the ring about its centroid (closed ring counted once)', () => {
    const sq: [number, number][] = [[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]];
    expect(scaleRing(sq, 2)).toEqual([[-1, -1], [3, -1], [3, 3], [-1, 3], [-1, -1]]);
  });
  it('reads the step\'s entry on the clip clock', () => {
    const s = { steps: [{ duration: 5, fx: {} }, { duration: 5, fx: { shapeReveal: on } }] } as never;
    expect(shapeRevealAt(s, 2)).toBeNull();
    expect(shapeRevealAt(s, 5.1)!.src).toBe('x.geojson');
  });
});
