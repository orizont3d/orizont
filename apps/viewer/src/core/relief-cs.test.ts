import { describe, expect, it } from 'vitest';
import { csColour, renderRelief } from './relief-analysis';

describe('the CS relief', () => {
  it('colours a hollow blue, a crest red, flat ground white, and darkens with the slope', () => {
    expect(csColour(0, 30, 0)).toEqual([255, 255, 255]);
    const hollow = csColour(10, 30, 0), crest = csColour(-10, 30, 0);
    expect(hollow[2]).toBeGreaterThan(hollow[0]);
    expect(crest[0]).toBeGreaterThan(crest[2]);
    expect(csColour(0, 30, 45)).toEqual([89, 89, 89]);
  });
  it('renders a bowl with a blue bottom', () => {
    const w = 5, h = new Float32Array(25).map((_, k) => ((k % w) - 2) ** 2 + (Math.floor(k / w) - 2) ** 2);
    const px = renderRelief('cs', h, w, w, 1, 14);
    const centre = px.slice(12 * 4, 12 * 4 + 3);
    expect(centre[2]).toBeGreaterThan(centre[0]);
  });
});
