import { describe, expect, it } from 'vitest';
import { decodeTracks, positionAt, positionsAt, toLonLat } from './traffic-tracks';

// Written by the pipeline (traffic_sumo.encode_tracks) for two tracks: the same bytes both sides test.
const HEX = '534d5431020000000000000000803740e17a14ae47614740cdcc4c3e03000000b01e0400000000003200000069007202000027015e051eff020000009822040019000000000000000a0005000000';
const bytes = (hex: string) => Uint8Array.from(hex.match(/../g)!.map((h) => parseInt(h, 16))).buffer;

describe('SMT1 tracks', () => {
  const set = decodeTracks(bytes(HEX));
  it('decodes what the pipeline wrote', () => {
    expect(set.lon0).toBe(23.5);
    expect(set.lat0).toBe(46.76);
    expect(set.q).toBeCloseTo(0.2, 6);
    expect(set.tracks).toHaveLength(2);
    expect(Array.from(set.tracks[0].t)).toEqual([27000, 27010.5, 27040]);
    expect(set.tracks[0].x[1]).toBeCloseTo(125.3, 0);   // quantised to 0.2 m
    expect(set.tracks[0].y[2]).toBeCloseTo(-35.2, 1);
    expect(set.tracks[1].t[1]).toBe(27101);
  });
  it('refuses another format', () => {
    expect(() => decodeTracks(new ArrayBuffer(40))).toThrow('SMT1');
  });
  it('interpolates linearly, is null outside a track, and gives the same answer for the same time', () => {
    const p = positionAt(set.tracks[0], 27005.25)!;
    expect(p.x).toBeCloseTo(62.7, 0);
    expect(p.heading).toBeCloseTo(0, 3);
    expect(positionAt(set.tracks[0], 26999)).toBeNull();
    expect(positionAt(set.tracks[0], 27041)).toBeNull();
    expect(Array.from(positionsAt(set, 27005.25))).toEqual(Array.from(positionsAt(set, 27005.25)));
  });
  it('lists only the vehicles on the road at that time', () => {
    expect(positionsAt(set, 27005).length).toBe(3);
    expect(positionsAt(set, 27100.5).length).toBe(3);
    expect(positionsAt(set, 27050).length).toBe(0);
  });
  it('maps local metres back to lon / lat', () => {
    const [lon, lat] = toLonLat(set, 0, 0);
    expect(lon).toBe(23.5);
    expect(lat).toBe(46.76);
    expect(toLonLat(set, 0, 111320)[1]).toBeCloseTo(47.76, 6);
  });
});
