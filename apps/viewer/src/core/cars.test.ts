import { describe, expect, it } from 'vitest';
import { carAt, carColour, CAR_COLOURS } from './cars';

describe('the cars as objects, the hourly traffic model', () => {
  it('moves a car along its lane at the pace, wrapping round, and leaves empty slots empty', () => {
    expect(carAt(2, 18, 400, 0, 9, 1, 0.5, 0.1)).toBe(36);
    expect(carAt(2, 18, 400, 10, 9, 0.5, 0.5, 0.1)).toBeCloseTo(81);
    expect(carAt(0, 18, 100, 20, 9, 1, 0.5, 0.1)).toBeCloseTo(80);
    expect(carAt(0, 18, 400, 0, 9, 1, 0.3, 0.6)).toBeNull();
  });

  it('picks a sober body colour by the seed', () => {
    expect(CAR_COLOURS).toContain(carColour(0.01));
    expect(carColour(0.999)).toBe(CAR_COLOURS[CAR_COLOURS.length - 1]);
  });
});

describe('the moving bands give way to the cars on the street', () => {
  it('draws the bands without the cars, and with them only below the zoom from which the cars show', async () => {
    const { trafficBandsShown, CARS_ONLY_ZOOM } = await import('./cars');
    expect(CARS_ONLY_ZOOM).toBe(16);
    expect(trafficBandsShown(false, 20)).toBe(true);
    expect(trafficBandsShown(true, 15.9)).toBe(true);
    expect(trafficBandsShown(true, 16)).toBe(false);
    expect(trafficBandsShown(true, 22)).toBe(false);
  });
});
