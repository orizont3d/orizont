// Population spikes: the packed file, the heights, the squares.
import { describe, expect, it } from 'vitest';
import { decodeSpikes, spikeHeight, spikeSquares } from './pop-spikes';

describe('population spikes', () => {
  it('decodes the packed cells', () => {
    const b = new ArrayBuffer(16); const v = new DataView(b);
    v.setInt16(0, Math.round(23.6 * 180), true); v.setInt16(2, Math.round(46.77 * 360), true); v.setUint32(4, 300000, true);
    v.setInt16(8, Math.round(-73.97 * 180), true); v.setInt16(10, Math.round(40.78 * 360), true); v.setUint32(12, 2000, true);
    const s = decodeSpikes(b);
    expect(s).toHaveLength(2); expect(s[0].lng).toBeCloseTo(23.6, 2); expect(s[0].lat).toBeCloseTo(46.77, 2); expect(s[1].people).toBe(2000);
  });
  it('makes heights linear or by decades', () => {
    expect(spikeHeight(10000, { scale: 0.25, log: false })).toBe(2500);
    expect(spikeHeight(100000, { scale: 1, log: true })).toBeCloseTo(200000);
    expect(spikeHeight(500, { scale: 1, log: true })).toBe(0);
    expect(spikeHeight(0, { scale: 1, log: false })).toBe(0);
  });
  it('draws a closed square of the side asked around the centre', () => {
    const fc = spikeSquares([{ lng: 23.6, lat: 46.77, people: 4000 }], 2, { scale: 0.25, log: false });
    const ring = (fc.features[0].geometry as { coordinates: number[][][] }).coordinates[0];
    expect(ring).toHaveLength(5); expect(ring[0]).toEqual(ring[4]);
    expect((ring[2][1] - ring[0][1]) * 111.32).toBeCloseTo(2, 3);
    expect(fc.features[0].properties).toEqual({ people: 4000, h: 1000 });
  });
});
