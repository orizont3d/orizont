// The animation clock: the export's frame time wins over the browser's clock, and lets go when the export ends.
import { afterEach, describe, expect, it } from 'vitest';
import { animSeconds, exporting, setExportTime } from './anim-clock';

afterEach(() => setExportTime(null));

describe('animSeconds', () => {
  it('is the frame time during an export, the same on every call', () => {
    setExportTime(12.5);
    expect(exporting()).toBe(true);
    expect(animSeconds()).toBe(12.5);
    expect(animSeconds()).toBe(12.5);
  });
  it('is the browser clock otherwise', () => {
    setExportTime(null);
    expect(exporting()).toBe(false);
    expect(Math.abs(animSeconds() - performance.now() / 1000)).toBeLessThan(0.05);
  });
});
