// Each checked car park's note says its spaces and where OSM has it.
import { describe, expect, it } from 'vitest';
import { noteLines, typed } from './place-notes';

describe('the notes at the city hall car parks', () => {
  it('names the car park and says its spaces and where OSM has it', () => {
    expect(noteLines({ name: 'Parcare Unirii', spaces: 93, in_osm: true, ground: true }, 'en')).toEqual(['Unirii', '93 spaces, at ground level']);
    expect(noteLines({ name: 'Parking Motilor', spaces: 382, in_osm: true, ground: false }, 'ro')).toEqual(['Motilor', '382 locuri, subteran / etaje']);
    expect(noteLines({ name: 'Parking Sala Polivalenta', spaces: 440, in_osm: false, ground: null }, 'en')[1]).toBe('440 spaces, not on OSM');
    expect(noteLines({ name: 'Park & Ride', spaces: 889, in_osm: true, ground: true }, 'en')[0]).toBe('Park & Ride');
  });
  it('types at its pace', () => { expect(typed(0, 30)).toBe(0); expect(typed(1, 30)).toBe(30); expect(typed(-1, 30)).toBe(0); });
});
