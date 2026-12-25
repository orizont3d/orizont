import { describe, expect, it } from 'vitest';
import { HEIGHT_HUE, heightHueColor, heightHueLegend, heightHueStops, hsv2rgb } from './height-hue';

describe('buildings colored by height as a turning hue (fx.extrusion.mode hue)', () => {
  it('turns HSV into hex', () => {
    expect(hsv2rgb(0, 1, 1)).toBe('#ff0000');
    expect(hsv2rgb(1 / 3, 1, 1)).toBe('#00ff00');
    expect(hsv2rgb(2 / 3, 1, 1)).toBe('#0000ff');
    expect(hsv2rgb(0.5, 0, 0.5)).toBe('#808080');
  });

  it('keeps the colors of the reference look: hue = 0.62 + height x 0.003, saturation 0.72, value 0.92', () => {
    // Every stop of the reference, as its own code writes them (0 to 330 m every 15 m).
    const reference = [0, '#4271eb', 15, '#4243eb', 30, '#6e42eb', 45, '#9b42eb', 60, '#c942eb', 75, '#eb42df', 90, '#eb42b1', 105, '#eb4284', 120, '#eb4256', 135, '#eb5b42', 150, '#eb8942', 165, '#ebb642', 180, '#ebe442', 195, '#c4eb42', 210, '#96eb42', 225, '#69eb42', 240, '#42eb48', 255, '#42eb76', 270, '#42eba4', 285, '#42ebd1', 300, '#42d6eb', 315, '#42a9eb', 330, '#427beb'];
    expect(heightHueStops()).toEqual(reference);
    expect(heightHueColor(0)).toBe(hsv2rgb(0.62, 0.72, 0.92));
  });

  it('comes back to the same color after one turn (about 333 m) and treats a negative height as 0', () => {
    expect(heightHueColor(1 / HEIGHT_HUE.turn)).toBe(heightHueColor(0));
    expect(heightHueColor(-20)).toBe(heightHueColor(0));
  });

  it('writes the stops from 0 to maxH every step, heights rising', () => {
    const stops = heightHueStops();
    expect(stops).toHaveLength(2 * (330 / 15 + 1));
    expect(stops[0]).toBe(0);
    expect(stops[stops.length - 2]).toBe(330);
    const hs = stops.filter((_, i) => i % 2 === 0) as number[];
    expect(hs.every((h, i) => i === 0 || h > hs[i - 1])).toBe(true);
    expect(stops.filter((_, i) => i % 2 === 1).every((c) => /^#[0-9a-f]{6}$/.test(String(c)))).toBe(true);
  });

  it('follows its parameters and never writes fewer than two stops', () => {
    expect(heightHueStops({ ...HEIGHT_HUE, step: 110 })).toHaveLength(8);
    expect(heightHueStops({ ...HEIGHT_HUE, step: 500, maxH: 10 })).toHaveLength(4);
    expect(heightHueColor(0, { ...HEIGHT_HUE, offset: 0 })).toBe(hsv2rgb(0, 0.72, 0.92));
    expect(heightHueColor(50, { ...HEIGHT_HUE, saturation: 0 })).toBe('#ebebeb');
  });

  it('gives the legend evenly spaced ticks with the scale\'s own colors', () => {
    const ticks = heightHueLegend(HEIGHT_HUE, 4);
    expect(ticks.map((t) => t.h)).toEqual([0, 110, 220, 330]);
    expect(ticks[1].color).toBe(heightHueColor(110));
  });
});
