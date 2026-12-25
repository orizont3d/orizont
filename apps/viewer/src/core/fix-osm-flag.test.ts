// The public "Fix on OSM" (core/fix-osm-flag.ts) is on at launch by default; with the default off it is on
// only when the link asks for it with ?f=osm.
import { describe, expect, it } from 'vitest';
import { FIX_OSM_DEFAULT, FIX_OSM_FLAG, FIX_OSM_UI, fixOsmOn } from './fix-osm-flag';

describe('fix-osm flag', () => {
  it('is on at launch by default', () => {
    expect(FIX_OSM_DEFAULT).toBe(true);
    expect(FIX_OSM_FLAG.enabled).toBe(true);
    expect(fixOsmOn('')).toBe(true);
    expect(fixOsmOn('?l=en&story=02')).toBe(true);
  });
  it('with the default off, on only with ?f=osm', () => {
    expect(fixOsmOn('', false)).toBe(false);
    expect(fixOsmOn('?f=poduri', false)).toBe(false);
    expect(fixOsmOn('?f=osmx', false)).toBe(false);
    expect(fixOsmOn('?f=corecteaza-osm', false)).toBe(false);
    expect(fixOsmOn('?f=osm', false)).toBe(true);
    expect(fixOsmOn('?f=poduri,osm', false)).toBe(true);
    expect(fixOsmOn('?f=poduri&f=osm', false)).toBe(true);
  });
  it('the default: on the card, the note first on a phone of 600 px or less', () => {
    expect(FIX_OSM_UI).toEqual({ placement: 'card', phone: 'note-first' });
  });
});
