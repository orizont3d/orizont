import type { Lang } from './types';
import type { IndexRow } from './any-city';

export const HALF_KM = 10;                        // the study box: 20 km on a side around the click
const KM_LAT = 110.574;
const KM_LNG_EQ = 111.320;
const NAME_RADIUS_KM = 12;                        // a unit centre farther than this from the click is not "this place"

export type Bbox = [number, number, number, number];
export interface KnownPlace { id: string; name: Record<Lang, string>; bbox: Bbox; hasLst: boolean }

export interface StudyCard {
  id: string; name: string; named: boolean; bbox: Bbox; lng: number; lat: number;
  /** A place of the registry that already holds the click: opening it replaces the run. */
  existing: KnownPlace | null; command: string; steps: { en: string; ro: string }[];
}

const round = (v: number, d = 4) => Math.round(v * 10 ** d) / 10 ** d;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

/** west, south, east, north around a point, `halfKm` each way, kept inside the world (a box never crosses the antimeridian). */
export function studyBbox(lng: number, lat: number, halfKm = HALF_KM): Bbox {
  const dLat = halfKm / KM_LAT;
  const dLng = halfKm / (KM_LNG_EQ * Math.max(0.05, Math.cos((lat * Math.PI) / 180)));
  const s = clamp(lat - dLat, -90, 90), n = clamp(lat + dLat, -90, 90);
  const w = clamp(lng - dLng, -180, 180), e = clamp(lng + dLng, -180, 180);
  return [round(w), round(s), round(e), round(n)];
}

export const kmBetween = (a: [number, number], b: [number, number]): number => {
  const rad = Math.PI / 180, dLat = (b[1] - a[1]) * rad, dLng = (b[0] - a[0]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
};

/** The nearest unit of the app's gazetteer within the radius, or null (the name is then not guessed). */
export function nameAt(rows: IndexRow[], lng: number, lat: number): IndexRow | null {
  let best: [number, IndexRow] | null = null;
  for (const r of rows) {
    const d = kmBetween([lng, lat], r.centre);
    if (d <= NAME_RADIUS_KM && (!best || d < best[0])) best = [d, r];
  }
  return best ? best[1] : null;
}

export const slug = (s: string) => fold(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const coordsName = (lng: number, lat: number) => `${Math.abs(round(lat, 2))}${lat >= 0 ? 'N' : 'S'} ${Math.abs(round(lng, 2))}${lng >= 0 ? 'E' : 'W'}`;

/** A shell-safe double-quoted argument: only a name from the gazetteer or the coordinates ever reaches it, but quote anyway. */
export const shellQuote = (s: string) => `"${s.replace(/(["\\$`])/g, '\\$1')}"`;

export function studyCommand(name: string, id: string, bbox: Bbox): string {
  return `pipeline/.venv/bin/python pipeline/new_place.py ${shellQuote(name)} --id ${id} --bbox ${bbox.join(',')} --lst`;
}

const inBox = (b: Bbox, lng: number, lat: number) => lng >= b[0] && lng <= b[2] && lat >= b[1] && lat <= b[3];

export const STEPS: StudyCard['steps'] = [
  { en: 'Find the clear Landsat 8 / 9 scenes of the last two warm seasons over the box (June to August north of the equator, December to February south of it).', ro: 'Caută scenele Landsat 8 / 9 senine din ultimele două sezoane calde peste careu (iunie-august la nord de ecuator, decembrie-februarie la sud).' },
  { en: 'Mask clouds, shadows, snow and water per pixel; take the clearest scene, or the median of three or more.', ro: 'Maschează norii, umbrele, zăpada și apa pe fiecare pixel; ia scena cea mai senină sau mediana a trei sau mai multe.' },
  { en: 'Write the surface temperature in °C at 30 m, with the dates, the source and the license (USGS, public domain).', ro: 'Scrie temperatura suprafeței în °C, la 30 m, cu datele, sursa și licența (USGS, domeniu public).' },
  { en: 'Add the place to the list of places, so it opens in the 3D city with the heat layer.', ro: 'Adaugă locul în lista de locuri, ca să se deschidă în orașul 3D cu stratul de căldură.' },
];

/** The card for a click. `gazetteer` is the rows already read (null = not read or unavailable); `places` is the registry. */
export function studyCard(lng: number, lat: number, gazetteer: IndexRow[] | null, places: KnownPlace[]): StudyCard {
  const row = gazetteer ? nameAt(gazetteer, lng, lat) : null;
  const name = row ? row.name : coordsName(lng, lat);
  const bbox = studyBbox(lng, lat);
  const id = slug(row ? row.name : `place ${coordsName(lng, lat)}`);
  const existing = places.find((p) => inBox(p.bbox, lng, lat)) ?? null;
  return { id, name, named: !!row, bbox, lng: round(lng), lat: round(lat), existing, command: studyCommand(name, id, bbox), steps: STEPS };
}

const T = {
  en: { title: 'Study this place', place: 'Place', unnamed: 'No name in the app\'s gazetteer here: the coordinates stand in for it.', box: 'Box (west, south, east, north)', what: 'What will be computed', run: 'The command, run on your machine', runNote: 'Nothing runs from this page. It writes data and a place file next to the app; reload the app afterwards and the place is in the list.', copy: 'Copy the command', copied: 'Copied', close: 'Close', existing: 'This spot is already inside a place of the app', open: 'Open', hasLst: 'with the heat layer', noLst: 'without the heat layer yet', honest: 'Surface temperature (what the satellite sees of roofs, ground and leaves on clear days), not air temperature.' },
  ro: { title: 'Studiază locul', place: 'Loc', unnamed: 'Niciun nume în gazetteerul aplicației aici: coordonatele îi țin locul.', box: 'Careu (vest, sud, est, nord)', what: 'Ce se va calcula', run: 'Comanda, rulată pe calculatorul tău', runNote: 'Nimic nu rulează din această pagină. Scrie datele și fișierul locului lângă aplicație; reîncarcă aplicația și locul apare în listă.', copy: 'Copiază comanda', copied: 'Copiat', close: 'Închide', existing: 'Punctul este deja într-un loc al aplicației', open: 'Deschide', hasLst: 'cu stratul de căldură', noLst: 'încă fără stratul de căldură', honest: 'Temperatura suprafeței (ce vede satelitul din acoperișuri, sol și frunze în zilele senine), nu temperatura aerului.' },
} as const;
export const studyText = (lang: Lang) => T[lang];
