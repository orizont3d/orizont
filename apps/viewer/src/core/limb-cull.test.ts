// The end card's globe keeps the dots well inside its limb; New York, 66 degrees from Cluj, is left off.
import { describe, expect, it } from 'vitest';
import { angleBetween, limbCull } from './limb-cull';

const cluj: [number, number] = [23.59, 46.77], ny = { id: 'manhattan', lng: -73.97, lat: 40.78 }, here = { id: 'cluj-napoca', lng: 23.59, lat: 46.77 }, bucharest = { id: 'b', lng: 26.1, lat: 44.43 };
describe('the dots on the end card\'s globe', () => {
  it('measures the great-circle distance', () => {
    expect(angleBetween(cluj, [ny.lng, ny.lat])).toBeGreaterThan(60);
    expect(angleBetween(cluj, [ny.lng, ny.lat])).toBeLessThan(70);
    expect(angleBetween(cluj, cluj)).toBe(0);
  });
  it('keeps the place and its neighbours, leaves the far side and the limb off', () => {
    expect(limbCull([here, ny, bucharest], cluj).map((c) => c.id)).toEqual(['cluj-napoca', 'b']);
    expect(limbCull([here, ny], [ny.lng, ny.lat]).map((c) => c.id)).toEqual(['manhattan']);
  });
});
