// The view described in words from the data, in the study's grammar
// (where, what with its number, against the city, how known, what is unknown), two or three sentences, both languages.
import { describe, expect, it } from 'vitest';
import { count, de, describeAccessView, fromDistrict, int, share } from './access-describe';

const sentences = (t: string) => t.split(/(?<=[.!?])\s+(?=[A-ZĂÂÎȘȚ0-9])/).filter(Boolean);
const manastur = { area: 'Mănăștur', places: 442, placesInfo: 14, crossings: 143, crossingsTactile: 17, signals: 29, signalsSoundYes: 17, cityInfoPct: 20.2, minPlaces: 20 };

describe('describeAccessView: the study grammar', () => {
  it('Mănăștur, as the study\'s second example says it (442 places, 14 that say something), with the city to compare', () => {
    const en = describeAccessView(manastur, 'en');
    expect(en).toBe('Mănăștur: what OpenStreetMap records about access. Of 442 mapped places, 14 record whether they can be entered by wheelchair (3.2%, against 20.2% in the whole city); 17 of 143 crossings record tactile paving, and 17 of 29 traffic signals record a sound signal. For the other 428, nothing is recorded: unknown, not inaccessible.');
    const ro = describeAccessView(manastur, 'ro');
    expect(ro).toBe('Mănăștur: ce notează OpenStreetMap despre acces. Din 442 de locuri cartate, 14 spun dacă se poate intra cu scaunul rulant (3,2 %, față de 20,2 % în tot orașul); 17 din 143 de treceri au notat pavajul tactil, iar 17 din 29 de semafoare au notat un semnal sonor. Pentru celelalte 428 nu e nimic înregistrat: necunoscut, nu inaccesibil.');
    for (const t of [en, ro]) expect(sentences(t).length).toBe(3);
  });

  it('the WHERE slot: a named landmark, the distance rounded to 0.5 km and one of eight directions', () => {
    const near = { landmark: { en: 'Unirii Square', ro: 'Piața Unirii' }, km: 3.3, dir: 'NW' as const };
    expect(describeAccessView({ ...manastur, area: 'Cordoș', near }, 'en')).toMatch(/^Cordoș, 3\.5 km northwest of Unirii Square: what OpenStreetMap records about access\./);
    expect(describeAccessView({ ...manastur, area: 'Cordoș', near }, 'ro')).toMatch(/^Cordoș, la 3,5 km spre nord-vest de Piața Unirii: ce notează OpenStreetMap despre acces\./);
  });

  it('skips an empty slot, never guesses: no share under the minimum, no crossings or signals when not given', () => {
    const small = describeAccessView({ area: 'Borhanci', places: 18, placesInfo: 0, minPlaces: 20, cityInfoPct: 20.2 }, 'en');
    expect(small).toBe('Borhanci: what OpenStreetMap records about access. Of 18 mapped places, none records whether they can be entered by wheelchair. For all of them, nothing is recorded: unknown, not inaccessible.');
    expect(small).not.toMatch(/%|crossing|signal/);
    expect(describeAccessView({ area: 'Sopor', places: 0, placesInfo: 0 }, 'ro')).toBe('Sopor: ce notează OpenStreetMap despre acces. Niciun loc nu e cartat aici.');
    expect(sentences(describeAccessView({ area: 'Sopor', places: 0, placesInfo: 0 }, 'en')).length).toBe(2);
  });

  it('a whole-recorded area says it is what the map records, not a check on the ground; singulars stay singular', () => {
    expect(describeAccessView({ area: 'X', places: 1, placesInfo: 1 }, 'en')).toContain('Of 1 mapped place, 1 records whether it can be entered by wheelchair (100%). Every mapped place here says something; it is what the map records, not a check on the ground.');
    expect(describeAccessView({ area: 'X', places: 1, placesInfo: 0 }, 'ro')).toContain('Din 1 loc cartat, niciunul nu spune');
  });

  it('numbers in each language: thousands, decimals, the Romanian "de" from 20 on', () => {
    expect([int(3919, 'en'), int(3919, 'ro'), share(79.8, 'en'), share(79.8, 'ro'), share(91, 'en')]).toEqual(['3,919', '3.919', '79.8%', '79,8 %', '91%']);
    expect([1, 19, 20, 101, 119, 120, 3919, 1584].map(de)).toEqual([false, false, true, false, false, true, false, true]);
    expect(count(3919, { en: ['place', 'places'], ro: ['loc', 'locuri'] }, 'ro')).toBe('3.919 locuri');
    expect(count(1584, { en: ['crossing', 'crossings'], ro: ['trecere', 'treceri'] }, 'ro')).toBe('1.584 de treceri');
  });

  it('says what is recorded, never a verdict: no pity language, no "wheelchair-bound", "inaccessible" only as "not inaccessible"', () => {
    for (const lang of ['en', 'ro'] as const) for (const s of [manastur, { area: 'Borhanci', places: 18, placesInfo: 0, minPlaces: 20 }]) {
      const t = describeAccessView(s, lang);
      expect(t).not.toMatch(/bound|confined|suffer|suferă|imobilizat|handicap|victim|[\u2013\u2014]| - /i);
      expect(t.replace(/not inaccessible|nu inaccesibil/g, '')).not.toMatch(/inaccessible|inaccesibil/);
    }
  });

  it('reads a district row of access-osm-areas.geojson as it is written by the pipeline', () => {
    const p = { kind: 'district-area', name: 'Centru', places: 1277, places_info: 453, info_pct: 35.5, crossings: 307, crossings_tactile: 6, signals: 210, signals_sound_yes: 65 };
    expect(describeAccessView(fromDistrict(p, 20.2, 20), 'en')).toContain('Of 1,277 mapped places, 453 record whether they can be entered by wheelchair (35.5%, against 20.2% in the whole city); 6 of 307 crossings record tactile paving, and 65 of 210 traffic signals record a sound signal. For the other 824, nothing is recorded');
  });
});
