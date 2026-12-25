import { describe, expect, it } from 'vitest';
import { moonPhase, PHASE_NAMES } from './moon-phase';

describe('the Moon\'s phase', () => {
  it('is full and new', () => {
    const full = moonPhase(new Date('2026-10-26T04:00Z'));
    expect(full.index).toBe(4);
    expect(full.lit).toBeGreaterThan(0.99);
    const fresh = moonPhase(new Date('2026-11-09T07:00Z'));
    expect(fresh.index).toBe(0);
    expect(fresh.age).toBeLessThan(1);
  });
  it('tells waxing from waning at the same lit share', () => {
    const before = moonPhase(new Date('2026-10-20T00:00Z'));
    const after = moonPhase(new Date('2026-11-01T00:00Z'));
    expect(before.waxing).toBe(true);
    expect(after.waxing).toBe(false);
    expect(PHASE_NAMES.en[before.index]).toBe('first quarter');
    expect(PHASE_NAMES.en[after.index]).toBe('last quarter');
    expect(after.age).toBeGreaterThan(before.age);
  });
});
