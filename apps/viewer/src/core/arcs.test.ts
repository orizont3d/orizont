// Arcs: the bump, the head's pace, the widths, the phases.
import { describe, expect, it } from 'vitest';
import { arcHeightM, arcWidth, headAt, phaseOf } from './arcs';

describe('arcs', () => {
  it('bumps to height x length at the middle and is flat at the ends', () => {
    expect(arcHeightM(0, 1000, 0.1)).toBeCloseTo(0); expect(arcHeightM(1, 1000, 0.1)).toBeCloseTo(0);
    expect(arcHeightM(0.5, 1000, 0.1)).toBeCloseTo(100000);
  });
  it('runs the head along, longer routes slower, wrapping in 0..1', () => {
    expect(headAt(0, 1000, 6, 0)).toBe(0);
    expect(headAt(3, 1000, 6, 0)).toBeCloseTo(0.5);
    expect(headAt(3, 2000, 6, 0)).toBeCloseTo(0.25);
    expect(headAt(7, 1000, 6, 0.9)).toBeGreaterThanOrEqual(0); expect(headAt(7, 1000, 6, 0.9)).toBeLessThan(1);
  });
  it('widens with the passengers, the busiest at full width, unknown as a hairline', () => {
    expect(arcWidth(400000, 400000, 4)).toBe(4); expect(arcWidth(100000, 400000, 4)).toBe(2);
    expect(arcWidth(null, 400000, 4)).toBeCloseTo(0.6);
    expect(phaseOf('LRCL-EGGW')).toBe(phaseOf('LRCL-EGGW')); expect(phaseOf('LRCL-EGGW')).not.toBe(phaseOf('LRCL-EDDF'));
  });
});
