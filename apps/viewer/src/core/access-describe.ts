// A map view described in words, generated from the data, in the
// study's grammar. One sentence per slot, in a fixed order; an empty slot is skipped, never guessed:
//   1. WHERE: the area's name (+ the distance and one of 8 directions from a named landmark, when given);
//   2. WHAT: the subject with its number and unit, (3.) compared with the whole city;
//   5. WHAT WE DO NOT KNOW: the gap, said explicitly ("nothing is recorded"), never "inaccessible".
// (Slot 6, the keys that lead further, belongs to the app, not to this text.) Two or three sentences, Romanian with diacritics,
// American English. Pure: no imports from the app, so the pipeline's numbers, a test and a screen reader read the same words.
// THE RULE: this says what OpenStreetMap RECORDS, not what is accessible; an untagged place is unknown, not inaccessible.

export type DescribeLang = 'en' | 'ro';
export type Compass = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';

export interface AccessViewStats {
  /** The area's name (a neighborhood, or the city's for the whole view). */
  area: string;
  /** Slot 1, optional: a named landmark, the distance in km (rounded here to 0.5) and the direction from it. */
  near?: { landmark: Record<DescribeLang, string>; km: number; dir: Compass } | null;
  /** Places mapped in the area (the study's classes) and how many of them carry any `wheelchair` value. */
  places: number;
  placesInfo: number;
  /** Crossings mapped and how many record `tactile_paving`; signals and how many record a sound (`traffic_signals:sound=yes`). */
  crossings?: number | null;
  crossingsTactile?: number | null;
  signals?: number | null;
  signalsSoundYes?: number | null;
  /** Slot 3: the share for the whole city, percent. */
  cityInfoPct?: number | null;
  /** Under this many places no share is said, only the counts (pipeline MIN_PLACES). */
  minPlaces?: number;
}

const DIR: Record<DescribeLang, Record<Compass, string>> = {
  en: { N: 'north', NE: 'northeast', E: 'east', SE: 'southeast', S: 'south', SW: 'southwest', W: 'west', NW: 'northwest' },
  ro: { N: 'nord', NE: 'nord-est', E: 'est', SE: 'sud-est', S: 'sud', SW: 'sud-vest', W: 'vest', NW: 'nord-vest' },
};

/** A whole number with the language's thousands separator (3,919 / 3.919). */
export function int(n: number, lang: DescribeLang): string {
  const s = String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'ro' ? '.' : ',');
  return n < 0 ? `-${s}` : s;
}

/** A share with one decimal at most: "3.2%" / "3,2 %". */
export function share(p: number, lang: DescribeLang): string {
  const r = Math.round(p * 10) / 10, s = Number.isInteger(r) ? String(r) : r.toFixed(1);
  return lang === 'ro' ? `${s.replace('.', ',')} %` : `${s}%`;
}

/** Romanian takes "de" between a number and its noun from 20 on (20 de locuri, 101 locuri, 120 de locuri). */
export const de = (n: number) => { const r = Math.abs(Math.round(n)) % 100; return n >= 20 && (r === 0 || r >= 20); };

/** "442 de locuri", "1 loc", "3,919 places", "1 place". */
export function count(n: number, nouns: Record<DescribeLang, [string, string]>, lang: DescribeLang): string {
  const noun = nouns[lang][n === 1 ? 0 : 1];
  return lang === 'ro' ? `${int(n, lang)} ${de(n) ? 'de ' : ''}${noun}` : `${int(n, lang)} ${noun}`;
}

const PLACE: Record<DescribeLang, [string, string]> = { en: ['mapped place', 'mapped places'], ro: ['loc cartat', 'locuri cartate'] };
const CROSSING: Record<DescribeLang, [string, string]> = { en: ['crossing', 'crossings'], ro: ['trecere', 'treceri'] };
const SIGNAL: Record<DescribeLang, [string, string]> = { en: ['traffic signal', 'traffic signals'], ro: ['semafor', 'semafoare'] };

const ok = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;

/** Two or three sentences: what is shown (where), the main number (compared with the city, with the word saying how it is known),
 *  what is unknown. */
export function describeAccessView(s: AccessViewStats, lang: DescribeLang): string {
  const ro = lang === 'ro';
  const out: string[] = [];

  // 1. WHERE + what the view is
  const near = s.near && ok(s.near.km) ? s.near : null;
  const km = near ? Math.max(0.5, Math.round(near.km * 2) / 2) : 0;
  const kmTxt = near ? (ro ? `${String(km).replace('.', ',')} km` : `${km} km`) : '';
  const where = near ? (ro ? `${s.area}, la ${kmTxt} spre ${DIR.ro[near.dir]} de ${near.landmark.ro}` : `${s.area}, ${kmTxt} ${DIR.en[near.dir]} of ${near.landmark.en}`) : s.area;
  out.push(ro ? `${where}: ce notează OpenStreetMap despre acces.` : `${where}: what OpenStreetMap records about access.`);

  // 2-4. WHAT, against the city, how known
  if (!ok(s.places) || s.places === 0) {
    out.push(ro ? 'Niciun loc nu e cartat aici.' : 'No place is mapped here.');
  } else {
    const info = Math.min(s.placesInfo, s.places);
    const enough = s.places >= (s.minPlaces ?? 1);
    const pct = enough ? (100 * info) / s.places : null;
    const cmp = pct !== null && ok(s.cityInfoPct) ? (ro ? `, față de ${share(s.cityInfoPct, lang)} în tot orașul` : `, against ${share(s.cityInfoPct, lang)} in the whole city`) : '';
    const shareTxt = pct !== null ? ` (${share(pct, lang)}${cmp})` : '';
    const who = info === 0 ? (ro ? 'niciunul nu spune' : 'none records') : ro ? `${int(info, lang)} ${info === 1 ? 'spune' : 'spun'}` : `${int(info, lang)} ${info === 1 ? 'records' : 'record'}`;
    let main = ro
      ? `Din ${count(s.places, PLACE, lang)}, ${who} dacă se poate intra cu scaunul rulant${shareTxt}`
      : `Of ${count(s.places, PLACE, lang)}, ${who} whether ${s.places === 1 ? 'it' : 'they'} can be entered by wheelchair${shareTxt}`;
    const extra: string[] = [];
    if (ok(s.crossings) && s.crossings > 0 && ok(s.crossingsTactile))
      extra.push(ro ? `${int(s.crossingsTactile, lang)} din ${count(s.crossings, CROSSING, lang)} au notat pavajul tactil` : `${int(s.crossingsTactile, lang)} of ${count(s.crossings, CROSSING, lang)} record tactile paving`);
    if (ok(s.signals) && s.signals > 0 && ok(s.signalsSoundYes))
      extra.push(ro ? `${int(s.signalsSoundYes, lang)} din ${count(s.signals, SIGNAL, lang)} au notat un semnal sonor` : `${int(s.signalsSoundYes, lang)} of ${count(s.signals, SIGNAL, lang)} record a sound signal`);
    if (extra.length) main += `; ${extra.join(ro ? ', iar ' : ', and ')}`;
    out.push(`${main}.`);

    // 5. WHAT WE DO NOT KNOW
    const rest = s.places - info;
    out.push(rest === 0
      ? (ro ? 'Fiecare loc cartat aici spune ceva; e ce notează harta, nu o verificare pe teren.' : 'Every mapped place here says something; it is what the map records, not a check on the ground.')
      : ro
        ? `Pentru ${info === 0 ? (rest === 1 ? 'el' : 'toate') : `celelalte ${int(rest, lang)}`} nu e nimic înregistrat: necunoscut, nu inaccesibil.`
        : `For ${info === 0 ? (rest === 1 ? 'it' : 'all of them') : `the other ${int(rest, lang)}`}, nothing is recorded: unknown, not inaccessible.`);
  }
  return out.join(' ');
}

/** A district row of access-osm-areas.geojson (pipeline/sources/access_osm.py) as the describer's input. */
export function fromDistrict(p: Record<string, unknown>, cityInfoPct: number | null, minPlaces: number): AccessViewStats {
  const n = (k: string) => (typeof p[k] === 'number' ? (p[k] as number) : null);
  return { area: String(p.name ?? ''), places: n('places') ?? 0, placesInfo: n('places_info') ?? 0, crossings: n('crossings'), crossingsTactile: n('crossings_tactile'),
    signals: n('signals'), signalsSoundYes: n('signals_sound_yes'), cityInfoPct, minPlaces };
}
