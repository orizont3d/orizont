import { describe, expect, it } from 'vitest';
import { SCAN, scanAt, scanClip } from './scan';

describe('the scanner', () => {
  it('sweeps 0 -> 1 -> 0 over a period, the same for the same time', () => {
    expect(scanAt(0, 10)).toBe(0);
    expect(scanAt(5, 10)).toBe(1);
    expect(scanAt(2.5, 10)).toBeCloseTo(0.5, 9);
    expect(scanAt(12.5, 10)).toBeCloseTo(scanAt(2.5, 10), 9);
  });
  it('the band stays inside the frame from one edge to the other', () => {
    expect(scanClip('band', 0, 0.2)).toBe('inset(0 80.00% 0 0.00%)');
    expect(scanClip('band', 1, 0.2)).toBe('inset(0 0.00% 0 80.00%)');
    expect(scanClip('circle', 0.5, 0.2)).toBe('circle(37.50% at 50% 50%)');
  });
  it('reduced motion: half and half, still; off by default', () => {
    expect(scanClip('band', 0.3, 0.2, true)).toBe('inset(0 0 0 50%)');
    expect(SCAN.enabled).toBe(false);
  });
});
