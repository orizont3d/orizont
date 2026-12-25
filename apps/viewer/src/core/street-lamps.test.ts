import { describe, expect, it } from 'vitest';
import { LAMP_SHAPE, lampColour } from './street-lamps';

describe('street lamps from OSM', () => {
  it('lights each head as the data says, else in the look colour', () => {
    expect(lampColour('led', '#e8a040')).toBe('#eef2ff');
    expect(lampColour('warm', '#e8a040')).toBe('#ffd9a0');
    expect(lampColour(null, '#e8a040')).toBe('#e8a040');
  });

  it('draws a wall bracket without a pole and a modern pole tallest', () => {
    expect(LAMP_SHAPE.wall.pole).toBe(0);
    expect(LAMP_SHAPE.arm.pole).toBeGreaterThan(LAMP_SHAPE.ornamental.pole);
  });
});
