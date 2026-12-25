import { describe, expect, it } from 'vitest';
import { defaultWidgets, formatWidgets, parseWidgets, shownWidgets, toggleWidget } from './screen-widgets';

describe('the screen instruments as layers (element 14)', () => {
  it('shows the scale, the camera and the weather by default, the labels as the theme says', () => {
    expect(defaultWidgets(true)).toEqual(['scale', 'camera', 'labels', 'weather']);
    expect(defaultWidgets(false)).toEqual(['scale', 'camera', 'weather']);
    expect(shownWidgets(undefined, false)).toEqual(['scale', 'camera', 'weather']);
    expect(shownWidgets([], true)).toEqual([]);
  });

  it('toggles one, keeping the order of the list', () => {
    expect(toggleWidget(['scale', 'camera'], 'compass', true)).toEqual(['compass', 'scale', 'camera']);
    expect(toggleWidget(['scale', 'camera'], 'scale', false)).toEqual(['camera']);
  });

  it('round-trips through the link, "none" being a clean screen', () => {
    expect(parseWidgets('legend,compass,bogus')).toEqual(['compass', 'legend']);
    expect(parseWidgets('weather,scale')).toEqual(['scale', 'weather']);
    expect(parseWidgets('none')).toEqual([]);
    expect(parseWidgets(null)).toBeUndefined();
    expect(parseWidgets('bogus')).toBeUndefined();
    expect(formatWidgets([])).toBe('none');
    expect(parseWidgets(formatWidgets(['scale', 'labels']))).toEqual(['scale', 'labels']);
  });
});
