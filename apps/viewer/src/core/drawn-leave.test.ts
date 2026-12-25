// The drawn paper leaving over the real map, eased, only when a look asks for it.
import { describe, expect, it } from 'vitest';
import { drawnLeave } from './drawn-reveal';

describe('the drawn paper leaving', () => {
  it('stays at 1 without `leave`; eases from 1 to 0 over `leave` seconds', () => {
    expect(drawnLeave({ leave: 0 }, 5)).toBe(1);
    expect(drawnLeave({ leave: 2 }, 0)).toBe(1);
    expect(drawnLeave({ leave: 2 }, 1)).toBeCloseTo(0.5, 9);
    expect(drawnLeave({ leave: 2 }, 2)).toBe(0);
    expect(drawnLeave({ leave: 2 }, 9)).toBe(0);
    expect(drawnLeave({ leave: 2, leaveAt: 3 }, 3)).toBe(1);
    expect(drawnLeave({ leave: 2, leaveAt: 3 }, 4)).toBeCloseTo(0.5, 9);
  });
});
