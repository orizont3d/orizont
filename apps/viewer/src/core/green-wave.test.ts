// The green wave reaches every car park once, in order of distance, and ends with the step.
import { describe, expect, it } from 'vitest';
import { GREEN_WAVE, frontRing, pulseAt, waveOf } from './green-wave';
import { carParksOf } from './park-fx-common';

describe('the green wave', () => {
  const hero: [number, number] = [23.541, 46.7586];
  const parks = [{ id: 'a', ha: 0.1, lng: 23.545, lat: 46.7586 }, { id: 'b', ha: 4, lng: 23.6, lat: 46.77 }, { id: 'c', ha: 1, lng: 23.58, lat: 46.76 }];
  it('measures each car park from the hero', () => {
    const w = waveOf(hero, parks);
    expect(w.d[0]).toBeGreaterThan(250); expect(w.d[0]).toBeLessThan(350);
    expect(w.max).toBe(w.d[1]);
  });
  it('pulses each car park exactly while the front passes it, nearer ones first', () => {
    const { d, max } = waveOf(hero, parks);
    const first = (i: number) => { for (let c = 0; c <= 1; c += 0.001) if (pulseAt(d[i], max, parks[i].ha, c, GREEN_WAVE)) return c; return -1; };
    expect(first(0)).toBeGreaterThan(0); expect(first(0)).toBeLessThan(first(2)); expect(first(2)).toBeLessThan(first(1));
    for (let i = 0; i < 3; i++) { expect(pulseAt(d[i], max, parks[i].ha, 0, GREEN_WAVE)).toBeNull(); expect(pulseAt(d[i], max, parks[i].ha, 1, GREEN_WAVE)).toBeNull(); }
  });
  it('draws a larger ring for a larger car park, never past its largest', () => {
    const { max } = waveOf(hero, parks);
    const d = 0.4 * max * (1 + GREEN_WAVE.span) - 0.5 * GREEN_WAVE.span * max;
    const small = pulseAt(d, max, 0.1, 0.4, GREEN_WAVE)!, big = pulseAt(d, max, 4, 0.4, GREEN_WAVE)!;
    expect(big.r).toBeGreaterThan(small.r); expect(big.r).toBeLessThanOrEqual(GREEN_WAVE.ring);
    expect(big.a).toBeGreaterThan(0); expect(big.a).toBeLessThanOrEqual(1);
  });
  it('shows the front only while the wave runs', () => {
    expect(frontRing(5000, 0, 0.16)).toBeNull(); expect(frontRing(5000, 1, 0.16)).toBeNull();
    expect(frontRing(5000, 0.5, 0.16)!.a).toBeCloseTo(0.55);
  });
  it('keeps one car park per OSM id, centred on its largest tile piece', () => {
    const sq = (x: number, s: number) => [[[x, 0], [x + s, 0], [x + s, s], [x, s], [x, 0]]];
    const got = carParksOf([
      { properties: { id: 'w/1', ha: 2, kind: 'parking' }, geometry: { type: 'Polygon', coordinates: sq(0, 0.001) } },
      { properties: { id: 'w/1', ha: 2, kind: 'parking' }, geometry: { type: 'Polygon', coordinates: sq(1, 0.01) } },
      { properties: { id: 'w/2', ha: 1, kind: 'brownfield' }, geometry: { type: 'Polygon', coordinates: sq(5, 0.01) } },
    ]);
    expect(got).toHaveLength(1); expect(got[0].lng).toBeCloseTo(1.005); expect(got[0].ha).toBe(2);
  });
});
