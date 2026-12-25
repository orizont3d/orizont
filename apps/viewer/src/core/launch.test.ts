import { describe, expect, it } from 'vitest';
import { LAUNCH_SET, isLaunched } from './launch';

describe('the launch moment', () => {
  it('has no date set, so nothing opens on its own', () => {
    expect(LAUNCH_SET).toBe(false);
    expect(isLaunched(Date.UTC(2026, 11, 8, 11, 0, 0))).toBe(false);
    expect(isLaunched(Date.UTC(2030, 0, 1))).toBe(false);
  });
});
