import { describe, expect, it, vi } from 'vitest';
import { nextFrame, tooSoon } from './frame-cap';
import { setExportTime } from '../core/anim-clock';
import type { Map as MLMap } from 'maplibre-gl';

describe('the start globe at 30 frames a second', () => {
  it('skips a frame drawn less than 1/30 s after the last', () => {
    expect(tooSoon(-1, 5)).toBe(false);
    expect(tooSoon(5, 5.01)).toBe(true);
    expect(tooSoon(5, 5.034)).toBe(false);
  });

  it('asks the map for one frame per interval, at once while exporting', () => {
    vi.useFakeTimers();
    const m = { triggerRepaint: vi.fn() } as unknown as MLMap;
    nextFrame(m); nextFrame(m); nextFrame(m);
    expect(m.triggerRepaint).not.toHaveBeenCalled();
    vi.advanceTimersByTime(40);
    expect(m.triggerRepaint).toHaveBeenCalledTimes(1);
    setExportTime(1);
    nextFrame(m);
    expect(m.triggerRepaint).toHaveBeenCalledTimes(2);
    expect(tooSoon(1, 1)).toBe(false);
    setExportTime(null);
    vi.useRealTimers();
  });
});
