import { describe, expect, it } from 'vitest';
import { cumulative, joinLegs, pointAlong, sliceTo, type LngLat } from './walk-geo';

const line: LngLat[] = [[23.59, 46.77], [23.591, 46.77], [23.591, 46.771]];
describe('the walking map\'s geometry, as its geo.js', () => {
  it('slices the route up to the metres walked, the dot at its end', () => {
    const cum = cumulative(line), half = cum[1] / 2;
    const s = sliceTo(line, cum, half);
    expect(s.length).toBe(2); expect(s[1][0]).toBeCloseTo(23.5905, 6);
    expect(pointAlong(line, cum, half).point).toEqual(s[1]);
    expect(sliceTo(line, cum, cum[2] + 50).at(-1)).toEqual(line[2]); // past the end: the whole route
    expect(Math.round(pointAlong(line, cum, cum[1] + 1).heading)).toBe(0); // the second segment runs north
  });
  it('joins the legs into one route without repeating the shared points', () => {
    expect(joinLegs([[line[0], line[1]], [line[1], line[2]]])).toEqual(line);
  });
});
