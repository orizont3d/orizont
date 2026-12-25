// The questions of the intents, the time words and near me go to the question service; every place name still stays a
// place search, the gazetteer's names and the street index's names included.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { compose, controlsOf, isQuestion } from './search-ask';
import type { Entry } from './ask';

// The real Cluj-Napoca gazetteer (data/, not in a clean checkout): without it the file's checks are skipped, not failed.
const GAZ = '../../data/cluj-napoca/gazetteer.json';
const hasData = existsSync(GAZ);
const gaz = hasData ? (JSON.parse(readFileSync(GAZ, 'utf8')) as Entry[]) : [];
const streets = existsSync('../../data/cluj-napoca/streets.json') ? (JSON.parse(readFileSync('../../data/cluj-napoca/streets.json', 'utf8')) as [string][]).map((s) => s[0]) : [];
const sq = (start: string) => gaz.find((e) => e[3] === 'square' && e[0].startsWith(start))?.[0] ?? start;
const U = sq('Piața Unirii'), MV = sq('Piața Mihai Viteazu'), MZ = sq('Piața Muzeului'), AIA = sq('Piața Avram Iancu'), MA = sq('Piața Mărăști');

const SECTION_7 = [
  `which benches in the shade can I reach on foot in ten minutes from ${U}`,
  'how many benches i can reach in 10 minutes',
  `how many benches within a 10-minute walk of ${MV}`,
  `where are the benches near ${MZ}`,
  `are there any benches in the shade within 5 minutes walk of ${U}`,
  `nearest bench in the shade from ${AIA}`,
  `show me schools within half an hour on foot of ${MA}`,
  `which pharmacies are within 750 m of ${U}`,
  `cate banci sunt la 10 minute de mers pe jos de ${U}`,
  `care banci la umbra sunt la zece minute pe jos de ${MV}`,
  `unde sunt bancile langa ${MZ}`,
  `exista banci la umbra la un sfert de ora de ${AIA}`,
  `cea mai apropiata banca la umbra de ${U}`,
  `arata-mi scolile la jumatate de ora de mers de ${MA}`,
  'how many benches near me in 10 minutes',
  `how many benches within 2 hours walk of ${U}`,
  `which banks are in ${U}`,
];

describe.skipIf(!hasData)('section 7: questions go to the service', () => {
  it.each(SECTION_7)('%s', (q) => expect(isQuestion(q)).toBe(true));
  it('more forms', () => {
    for (const q of [`benches within 10 minutes walk of ${U}`, `restaurants on foot in ten minutes from ${U}`, `cafenele la douazeci si cinci de minute de ${U}`, `is there a playground within 500 m of ${U}`, `closest pharmacy to ${U}`, 'count benches within 300 m of here']) expect(isQuestion(q), q).toBe(true);
  });
});

describe.skipIf(!hasData)('16: place searches stay place searches', () => {
  it('the listed names', () => {
    for (const n of ['Piața 1 Mai', 'Strada 21 Decembrie 1989', 'VIVO!', 'Piata 1 Mai', 'Calea Dorobanților 14', 'Strada Memorandumului 28', 'Unirii', 'Which', 'Care', 'Find', 'Exista']) expect(isQuestion(n), n).toBe(false);
  });
  it('every gazetteer name', () => { for (const e of gaz) expect(isQuestion(e[0]), e[0]).toBe(false); });
  it('every street of the street index', () => { for (const s of streets) expect(isQuestion(s), s).toBe(false); });
});

describe.skipIf(!hasData)('the controls of a dictionary kind', () => {
  it('carry the words heard and write them back', () => {
    const c = controlsOf({ place: { name: U }, layer: 'osm:amenity/bench', mode: 'walk', minutes: 10, meters: 750, fragments: [{ text: 'benches', role: 'what' }] });
    expect(c).toEqual({ kind: 'osm:amenity/bench', mode: 'walk', minutes: 10, metres: 750, place: U, label: 'benches' });
    expect(compose({ ...c!, minutes: 12 }, 'en')).toBe(`how many benches within 12 minutes walk of ${U}`);
  });
  it('none for near me, here or the nearest one (nothing the slider can write back)', () => {
    expect(controlsOf({ place: { name: 'your location' }, layer: 'osm:amenity/bench', mode: 'walk', minutes: 10, meters: 750, at: 'me' })).toBeNull();
    expect(controlsOf({ place: { name: U }, layer: 'osm:amenity/bench', mode: null, minutes: null, meters: null })).toBeNull();
  });
});
