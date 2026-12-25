// A point's synthetic place is put where the app reads its places, never listed, with its manifest held in
// memory (nothing fetched for a `loc-` place); the latitude is held to the web mercator limit.
import { describe, expect, it } from 'vitest';
import { memoryManifest } from '@orizont3d/data/manifest';
import { placeIds, places } from './config';
import { heldLoc, locAt, locPlaceFor, locVersion, MERCATOR_MAX_LAT, putLocPlace, subscribeLoc } from './loc-open';
import { locPlace } from './loc-place';

describe('loc-open', () => {
  it('locAt: rounded to, latitude held to the web mercator limit, null when not a point', () => {
    expect(locAt(46.771234, 23.592345)).toEqual({ lat: 46.7712, lon: 23.5923 });
    expect(locAt(89.9, 10)).toEqual({ lat: MERCATOR_MAX_LAT, lon: 10 });
    expect(locAt(-89.9, 10)).toEqual({ lat: -MERCATOR_MAX_LAT, lon: 10 });
    expect(locAt(Number.NaN, 10)).toBeNull();
    expect(locAt(10, 200)).toBeNull();
  });
  it('putLocPlace: in the places, not in the list; an empty manifest in memory; the town state kept', () => {
    const ids = [...placeIds];
    let calls = 0;
    const off = subscribeLoc(() => { calls++; });
    const v = locVersion();
    const lp = putLocPlace(locPlace({ lat: 46.8667, lon: 23.05 }, null));
    expect(places[lp.place.id]).toBe(lp.place);
    expect(placeIds).toEqual(ids);
    expect(memoryManifest(lp.place.id)).toEqual({});
    expect(heldLoc(lp.place.id)?.nearest).toBe('pending');
    expect(locVersion()).toBe(v + 1);
    expect(calls).toBe(1);
    putLocPlace(lp, { nearest: 'done', manifest: { loc: { source: 'x', license: null as never, extracted: null, count: 1, stats: {} } } });
    expect(heldLoc(lp.place.id)?.nearest).toBe('done');
    expect(Object.keys(memoryManifest(lp.place.id) ?? {})).toEqual(['loc']);
    putLocPlace(lp);                               // no manifest given: the one held stays
    expect(Object.keys(memoryManifest(lp.place.id) ?? {})).toEqual(['loc']);
    off();
  });
  it('locPlaceFor: the place already held, else a new one named by its coordinates', () => {
    const a = locPlaceFor({ lat: -20.1234, lon: 57.5 });
    expect(a.place.name.en).toBe('20.1234° S, 57.5000° E');
    expect(locPlaceFor({ lat: -20.1234, lon: 57.5 })).toBe(a);
  });
});
