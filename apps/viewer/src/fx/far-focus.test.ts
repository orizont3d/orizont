import { describe, expect, it } from 'vitest';
import { FAR_FOCUS, farBlur } from './far-focus';
import { fxDefaults } from '../core/fx';

describe('The background\'s depth of field', () => {
  const on = { ...FAR_FOCUS, enabled: true };
  it('is off by default', () => { expect(fxDefaults().farFocus.enabled).toBe(false); expect(farBlur(FAR_FOCUS, 1, 80)).toBe(0); });
  it('is sharp below the focus line, softest at the top', () => {
    expect(farBlur(on, 0.3, 80)).toBe(0);
    expect(farBlur(on, on.focusY, 80)).toBe(0);
    expect(farBlur(on, 1, 80)).toBeCloseTo(on.blur, 9);
    expect(farBlur(on, 0.8, 80)).toBeLessThan(farBlur(on, 0.95, 80));
  });
  it('follows the tilt: nothing looking down, full on the street view', () => {
    expect(farBlur(on, 1, 30)).toBe(0);
    expect(farBlur(on, 1, 60)).toBeGreaterThan(0);
    expect(farBlur(on, 1, 60)).toBeLessThan(farBlur(on, 1, 78));
  });
});
