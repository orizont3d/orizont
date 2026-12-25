// The last zone seen is kept in this browser only and read back only when it still fits.
import { describe, expect, it } from 'vitest';
import { LAST_ZONE_KEY, clearLastZone, readLastZone, saveLastZone, validCamera } from './last-zone';

const store = () => { const o: Record<string, string> = {}; return { o, getItem: (k: string) => o[k] ?? null, setItem: (k: string, v: string) => { o[k] = v; }, removeItem: (k: string) => { delete o[k]; } }; };
const cam = { lng: 23.59, lat: 46.77, zoom: 13.2, bearing: -20, pitch: 55 };
const any = () => true;

describe('the last zone', () => {
  it('is kept and read back: the place, the theme, the camera', () => {
    const s = store();
    saveLastZone({ place: 'cluj-napoca', theme: 'noapte', cam }, s);
    expect(Object.keys(s.o)).toEqual([LAST_ZONE_KEY]);
    expect(LAST_ZONE_KEY.startsWith('od')).toBe(true); // the privacy page names the keys starting with "od"
    expect(readLastZone(any, any, s)).toEqual({ place: 'cluj-napoca', theme: 'noapte', cam });
  });

  it('keeps nothing but the place, the theme and the camera', () => {
    const s = store();
    saveLastZone({ place: 'manhattan', theme: 'noapte', cam, story: 'x', when: 'y' } as never, s);
    expect(Object.keys(JSON.parse(s.o[LAST_ZONE_KEY])).sort()).toEqual(['cam', 'place', 'theme']);
  });

  it('a place the build does not open reads as nothing; an unknown theme or a broken camera is dropped', () => {
    const s = store();
    saveLastZone({ place: 'bristol', theme: 'noapte', cam }, s);
    expect(readLastZone((p) => p === 'cluj-napoca', any, s)).toBeNull();
    s.o[LAST_ZONE_KEY] = JSON.stringify({ place: 'cluj-napoca', theme: 'gone', cam: { ...cam, zoom: 'far' } });
    expect(readLastZone(any, (t) => t === 'noapte', s)).toEqual({ place: 'cluj-napoca' });
    for (const raw of ['', 'null', '{', '[]', '{"place":5}', '"cluj-napoca"']) { s.o[LAST_ZONE_KEY] = raw; expect(readLastZone(any, any, s)).toBeNull(); }
  });

  it('a camera is five finite numbers in range', () => {
    expect(validCamera(cam)).toBe(true);
    for (const bad of [null, {}, { ...cam, lng: 181 }, { ...cam, lat: -91 }, { ...cam, zoom: -1 }, { ...cam, zoom: 30 }, { ...cam, pitch: 90 }, { ...cam, bearing: Infinity }, { ...cam, lat: NaN }]) expect(validCamera(bad)).toBe(false);
  });

  it('can be forgotten, and survives storage that throws or is missing', () => {
    const s = store();
    saveLastZone({ place: 'cluj-napoca' }, s);
    clearLastZone(s);
    expect(readLastZone(any, any, s)).toBeNull();
    const bad = { getItem: () => { throw new Error('off'); }, setItem: () => { throw new Error('off'); }, removeItem: () => { throw new Error('off'); } };
    expect(readLastZone(any, any, bad)).toBeNull();
    expect(() => saveLastZone({ place: 'x' }, bad)).not.toThrow();
    expect(() => clearLastZone(bad)).not.toThrow();
    expect(readLastZone(any, any, null)).toBeNull();
  });
});
