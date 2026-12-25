import { describe, expect, it } from 'vitest';
import { clipScaleBarShown, scaleCentreNote } from './scale';
import { northArrowShown } from './north-arrow';

describe('The north arrow', () => {
  it('is hidden on a top-down frame with bearing 0, also 360', () => {
    expect(northArrowShown({ bearing: 0, pitch: 0, zoom: 12 })).toBe(false);
    expect(northArrowShown({ bearing: 360, pitch: 0, zoom: 12 })).toBe(false);
    expect(northArrowShown({ bearing: -0.4, pitch: 0, zoom: 12 })).toBe(false);
  });
  it('is shown when the camera is turned, tilted or on the globe', () => {
    expect(northArrowShown({ bearing: 25, pitch: 0, zoom: 12 })).toBe(true);
    expect(northArrowShown({ bearing: -90, pitch: 0, zoom: 12 })).toBe(true);
    expect(northArrowShown({ bearing: 0, pitch: 45, zoom: 12 })).toBe(true);
    expect(northArrowShown({ bearing: 0, pitch: 0, zoom: 2 })).toBe(true);
    expect(northArrowShown({ bearing: 0, pitch: 0, zoom: 12 }, 'globe')).toBe(true);
  });
});

describe('5.4 / 5.5: the scale bar rule', () => {
  it('a clip frame has the bar at pitch 15 or less, not above, not on the globe, and a step can opt out', () => {
    expect(clipScaleBarShown({}, [0, 46, 12, 0, 0])).toBe(true);
    expect(clipScaleBarShown({}, [0, 46, 12, 0, 15])).toBe(true);
    expect(clipScaleBarShown({}, [0, 46, 12, 0, 16])).toBe(false);
    expect(clipScaleBarShown({}, [0, 46, 3, 0, 0])).toBe(false);
    expect(clipScaleBarShown({}, [0, 46, 12, 0, 0], 'globe')).toBe(false);
    expect(clipScaleBarShown({ scaleBar: false }, [0, 46, 12, 0, 0])).toBe(false);
  });
  it('the live scale says "at center" past 15 degrees, in the page language', () => {
    expect(scaleCentreNote(0, 'en')).toBe('');
    expect(scaleCentreNote(15, 'ro')).toBe('');
    expect(scaleCentreNote(40, 'en')).toBe('at center');
    expect(scaleCentreNote(40, 'ro')).toBe('la centru');
  });
});
