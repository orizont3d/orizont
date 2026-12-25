// M4 "click anywhere": the screens of the instant-point path, one lazy chunk loaded only with `?f=loc`. openPoint a
// point (a click on the globe or the map, Enter under a crosshair, a typed point) -> openLoc:
//                  a published place opens as today; else the point's synthetic place opens (core/loc-open.ts) and
//                  `?loc=` is in the link;
//   LocWatch       always on with the flag: the map's click and Enter outside any place, its crosshair, the 2 km
//                  circle, the nearest town read from the local GeoNames cells (core/loc-point.ts, never a public
//                  geocoder), and the polite announcement of each result;
//   LocPanel       the card of a point's place: its name or coordinates, the nearest town, the area, "First tour",
//                  the layers (PlanetLayers) and their credits (PlanetCredits), and "Pick a point";
//   LocPointForm   "Pick a point": latitude and longitude typed, the keyboard's way and the list alternative.
// Null over wrong: nothing here states a figure of the point; the layer list says what is shown and what is missing.
import './loc-view.css';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { GeoJSONSource, Map as MLMap, MapMouseEvent } from 'maplibre-gl';
import { dataUrl } from '@orizont3d/data/data';
import { memoryManifest } from '@orizont3d/data/manifest';
import { GENERATOR_FLAG } from '../core/generator-flag';
import { places } from '../core/config';
import { PUBLIC } from '../core/public-build';
import { openPanel } from '../core/ui-simple';
import { formatLoc, locText, parseLoc, type Loc } from '../core/loc-link';
import { isLocId, LOC_NEAR_KM, locId, locPlace, openLoc, type LocPlace } from '../core/loc-place';
import { heldLoc, locAt, putLocPlace, type HeldLoc } from '../core/loc-open';
import { nearestPlace, snapCell } from '../core/loc-point';
import { twinTown } from '../core/near-town';
import { planetCredits, planetRows } from '../core/layer-cascade/planet';
import { locStory, type LocStoryInput } from '../core/loc-story';
import { putStory, type Story } from '../core/stories';
import { modules as allModules } from '../core/modules';
import { usableModule } from '../core/module';
import { userLayersFor, yourDataStep } from '../userdata/your-data-step';
import { PlanetCredits, PlanetLayers } from '../ui/PlanetLayers';
import { locFiguresFor } from './loc-figures-read';
import { H3Panel, subscribeHexes } from './h3-panel';
import { resolveBoundary } from './h3-figures-read';
import { drawOvertureBuildings, OVB, overtureResolution } from './overture-buildings-draw';
import type { AppState, HandoffCamera, Lang } from '../core/types';

const num = (v: number, lang: Lang) => v.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US', { maximumFractionDigits: 1 });

export const LOC_TEXT = {
  en: {
    region: 'The point you picked', coords: 'Coordinates', area: 'Area',
    near: (name: string, km: string) => `Nearest named place: ${name}, ${km} km away (GeoNames).`,
    nearNone: `No named place within ${LOC_NEAR_KM} km: the map is named by its coordinates.`,
    nearPending: 'Looking for the nearest named place...',
    nearFailed: 'The list of place names could not be read: the map is named by its coordinates.',
    firstTour: 'First tour', firstTourNote: 'A short story of this point, made in your browser from global open data.',
    tourNone: 'No tour could be made for this point.', tourOpened: (name: string) => `First tour of ${name} opened.`,
    another: 'Another story', anotherNote: 'A different short story of this point, composed by the story generator from the same open data.',
    anotherNone: 'No other story could be made for this point. Why:', anotherOpened: (name: string) => `Another story of ${name} opened.`,
    layers: 'Layers at this point', credits: 'Sources',
    pick: 'Pick a point', field: 'Latitude, longitude', go: 'Open',
    hint: 'For example 46.7712, 23.5923. You can also click the map or the globe, or focus it and press Enter.',
    bad: 'Not a point. Write the latitude, then the longitude, for example 46.7712, 23.5923.',
    opened: (name: string) => `Map opened: ${name}.`,
    inPlace: (name: string) => `This point is in ${name}: its own map opens.`,
    shown: (k: number, n: number) => `${k} of ${n} layers shown here.`,
    missing: (list: string) => `Missing here: ${list}.`,
    mapHint: 'Click anywhere outside the place, or press Enter, to open the map of a point.',
    mapHintLoc: 'Click anywhere, or press Enter, to open the map of another point.',
  },
  ro: {
    region: 'Punctul ales', coords: 'Coordonate', area: 'Zona',
    near: (name: string, km: string) => `Cea mai apropiată localitate: ${name}, la ${km} km (GeoNames).`,
    nearNone: `Nicio localitate în ${LOC_NEAR_KM} km: harta poartă numele coordonatelor.`,
    nearPending: 'Caut cea mai apropiată localitate...',
    nearFailed: 'Lista de localități nu a putut fi citită: harta poartă numele coordonatelor.',
    firstTour: 'Primul tur', firstTourNote: 'O poveste scurtă a acestui punct, făcută în browserul tău din date globale deschise.',
    tourNone: 'Pentru acest punct nu s-a putut face un tur.', tourOpened: (name: string) => `S-a deschis primul tur: ${name}.`,
    another: 'Altă poveste', anotherNote: 'O altă poveste scurtă a acestui punct, compusă de generatorul de povești din aceleași date deschise.',
    anotherNone: 'Pentru acest punct nu s-a putut face altă poveste. De ce:', anotherOpened: (name: string) => `S-a deschis altă poveste: ${name}.`,
    layers: 'Straturile în acest punct', credits: 'Surse',
    pick: 'Alege un punct', field: 'Latitudine, longitudine', go: 'Deschide',
    hint: 'De exemplu 46.7712, 23.5923. Poți și să dai clic pe hartă sau pe glob, sau să-l selectezi și să apeși Enter.',
    bad: 'Nu e un punct. Scrie latitudinea, apoi longitudinea, de exemplu 46.7712, 23.5923.',
    opened: (name: string) => `Harta s-a deschis: ${name}.`,
    inPlace: (name: string) => `Punctul e în ${name}: se deschide harta locului.`,
    shown: (k: number, n: number) => `${k} din ${n} straturi afișate aici.`,
    missing: (list: string) => `Lipsesc aici: ${list}.`,
    mapHint: 'Dă clic oriunde în afara locului sau apasă Enter ca să deschizi harta unui punct.',
    mapHintLoc: 'Dă clic oriunde sau apasă Enter ca să deschizi harta altui punct.',
  },
} as const;

// ---- the announcement (one polite live region, LocWatch) ----

let say: ((s: string) => void) | null = null;
/** Says a line in the path's live region (polite). */
export const announce = (s: string) => say?.(s);

/** The nearest-town line of a point's place. */
export function nearLine(h: HeldLoc, lang: Lang): string {
  const t = LOC_TEXT[lang];
  if (h.nearest === 'pending') return t.nearPending;
  if (h.nearest === 'failed') return t.nearFailed;
  return h.lp.nearest && h.lp.nearestKm !== null ? t.near(h.lp.nearest.name, num(h.lp.nearestKm, lang)) : t.nearNone;
}

/** What is said when a point's place opens or its town arrives: its name, the nearest town, the layers shown, and
 *  what is missing, by name. */
export function locAnnouncement(h: HeldLoc, lang: Lang): string {
  const t = LOC_TEXT[lang];
  const rows = planetRows(h.lp.layers, lang);
  const missing = rows.filter((r) => r.state === 'missing').map((r) => r.title);
  return [t.opened(h.lp.place.name[lang]), nearLine(h, lang), t.shown(rows.length - missing.length, rows.length), missing.length ? t.missing(missing.join(', ')) : '']
    .filter(Boolean).join(' ');
}

// ---- opening a point ----

export interface LocDeps {
  /** Whether the start screen is up (a published place then opens its start card in the public build, as a city's point does). */
  home: boolean;
  pickPlace: (id: string, from?: HandoffCamera, extra?: Partial<AppState>) => void;
  setStartCard?: (id: string | null) => void;
  lang: Lang;
}

/** The layers a point's place opens with (core/loc-place.ts LOC_OPEN_MODULES: the land cover): only the modules this
 *  build carries and the point can draw (none in a build without them: the point then opens with no layer). */
export const locOpenModules = (lp: LocPlace): string[] => lp.place.modules.filter((id) => usableModule(allModules[id], lp.place));

/** A point: the published place that holds it opens as today; else its synthetic place, with `loc` in the state. */
export function openPoint(lat: number, lon: number, deps: LocDeps, from?: HandoffCamera): { kind: 'place'; id: string } | { kind: 'loc'; id: string } | null {
  const loc = locAt(lat, lon);
  if (!loc) return null;
  const held = heldLoc(locId(loc));
  const hit = held ? { kind: 'loc' as const, loc: held.lp } : openLoc(loc, Object.values(places), null);
  if (hit.kind === 'place') {
    announce(LOC_TEXT[deps.lang].inPlace(places[hit.id]?.name[deps.lang] ?? hit.id));
    if (deps.home && PUBLIC && deps.setStartCard) deps.setStartCard(hit.id);
    else deps.pickPlace(hit.id, from, { loc: undefined });
    return hit;
  }
  const lp = held ? held.lp : putLocPlace(hit.loc, { nearest: 'pending' });
  deps.pickPlace(lp.place.id, from, { modules: locOpenModules(lp), loc: lp.loc });
  return { kind: 'loc', id: lp.place.id };
}

/** The start globe's landing for a picked point (globe-start/point-pick.ts: id `loc:<lat>,<lng>`). */
export function openFromFlight(id: string, from: HandoffCamera | undefined, deps: LocDeps) {
  const loc = parseLoc(id.replace(/^loc:/, ''));
  if (loc) openPoint(loc.lat, loc.lon, deps, from);
}

/** The nearest town of a held point, from the local GeoNames cells (CC BY 4.0); its place is made again with it. */
export async function resolveNearest(id: string, fetcher: typeof fetch = fetch): Promise<HeldLoc | null> {
  const h = heldLoc(id);
  if (!h || h.nearest !== 'pending') return h;
  try {
    const n = await nearestPlace(h.lp.loc.lat, h.lp.loc.lon, dataUrl, LOC_NEAR_KM, fetcher);
    // two places of this name in the county: the nearest town says which
    const town = n ? await twinTown({ name: n.name, lat: n.lat, lon: n.lon, geonameid: n.geonameid, country: n.country, admin1: n.admin1 }, dataUrl, fetcher) : null;
    const near = n ? { name: n.name, lat: n.lat, lon: n.lon, country: n.country, admin1: n.admin1, population: n.population, geonameid: n.geonameid, town } : null;
    putLocPlace(locPlace(h.lp.loc, near), { nearest: 'done' });
  } catch {
    putLocPlace(h.lp, { nearest: 'failed' });
  }
  return heldLoc(id);
}

// ---- "First tour" (M5's template, core/loc-story.ts; played by the existing Story and Play) ----

/** Builds the First tour of a point's place: its manifest is held in memory for the player (no folder is fetched), the
 *  story put in the app's list (`mine-loc-...`). Building counts: not read for an area yet, so null (the tour then says
 *  the heights are not counted). `figures`: the area's shares read from the planet class tiles (`locFiguresFor`), when
 *  those layers are served. null: no tour, with the template's reason in the console. */
export function firstTour(lp: LocPlace, figures?: LocStoryInput['figures']): Story | null {
  const r = locStory({
    loc: lp, cell: snapCell(lp.loc.lat, lp.loc.lon).key, ...(figures ? { figures } : {}),
    modules: Object.values(allModules).map((m) => ({ id: m.id, requires: m.requires })),
    buildings: null,
    yourData: yourDataStep(lp.place, userLayersFor(lp.place)),
  });
  if ('skip' in r) { console.warn(`first tour: none for ${lp.place.id} (${r.skip})`); return null; }
  // merged with what is held (the figures of an "Another story" of this point stay readable)
  putLocPlace(lp, { manifest: { ...memoryManifest(lp.place.id), ...r.manifest } as never });
  return putStory(r.story) ? r.story : null;
}

/** "Another story" (flags `loc` and `generator`; core/story-gen/gen-loc.ts): the generator on the point's in-memory manifest,
 *  the alternative `alt` (1, 2, ...). The story is put in the app's list (`mine-loc-gen-...`) and its figures held in memory
 *  beside the tour's. `why`: the absences when no story can be made (never empty). Not in the public build: the import is
 *  dead code there, so the generator's chunk is not emitted. */
export async function anotherTour(lp: LocPlace, alt: number, figures?: LocStoryInput['figures']): Promise<{ story: Story } | { why: { en: string; ro: string }[] }> {
  if (import.meta.env.VITE_PUBLIC === '1') return { why: [{ en: 'the story generator is not part of this build', ro: 'generatorul de povești nu face parte din acest build' }] };
  const m = await import('../core/story-gen/gen-loc-browser');
  const r = m.anotherStory({ loc: lp, cell: snapCell(lp.loc.lat, lp.loc.lon).key, alt, ...(figures ? { figures } : {}), buildings: null });
  if ('none' in r) return { why: r.absences.map((a) => ({ en: `${a.what}: ${a.detail.en}`, ro: `${a.what}: ${a.detail.ro}` })) };
  putLocPlace(lp, { manifest: { ...memoryManifest(lp.place.id), ...r.manifest } as never });
  return putStory(r.story) ? { story: r.story } : { why: [{ en: 'the story could not be put in the list', ro: 'povestea nu a putut fi pusă în listă' }] };
}

// ---- the map: click, Enter, crosshair, the area, the town ----

// A new style keeps our sources (the theme swap's transformStyle, map/clip-plan.ts carryOwn, carries every source the
// new style does not name) but drops their layers, so "the source is there" no longer means "it is drawn". The layers
// are put back whenever one is missing.
/** Whether a drawing of the point (its source and its layers) is missing on the map's style. */
export const drawingMissing = (m: Pick<MLMap, 'getSource' | 'getLayer'>, source: string, layers: readonly string[]) => !m.getSource(source) || layers.some((id) => !m.getLayer(id));

const AREA = 'loc:area';
const AREA_LAYERS = [`${AREA}-casing`, `${AREA}-line`] as const;
export function drawArea(m: MLMap, lp: LocPlace | null) {
  if (!m.getStyle()) return;
  const data = { type: 'Feature' as const, geometry: lp ? lp.boundary.geometry : { type: 'Polygon' as const, coordinates: [] }, properties: {} };
  const src = m.getSource(AREA) as GeoJSONSource | undefined;
  if (src) src.setData(data as never);
  else if (lp) m.addSource(AREA, { type: 'geojson', data: data as never });
  if (!lp) return;
  if (!m.getLayer(AREA_LAYERS[0])) m.addLayer({ id: AREA_LAYERS[0], type: 'line', source: AREA, paint: { 'line-color': '#000', 'line-opacity': 0.55, 'line-width': 4 } });
  if (!m.getLayer(AREA_LAYERS[1])) m.addLayer({ id: AREA_LAYERS[1], type: 'line', source: AREA, paint: { 'line-color': '#fff', 'line-width': 2, 'line-dasharray': [2, 2] } });
}

const HEX = 'loc:h3';
const HEX_LAYERS = [`${HEX}-casing`, `${HEX}-line`] as const;
export function drawHexes(m: MLMap, fc: GeoJSON.FeatureCollection | null) {
  if (!m.getStyle()) return;
  const data = fc ?? { type: 'FeatureCollection' as const, features: [] };
  const src = m.getSource(HEX) as GeoJSONSource | undefined;
  if (src) src.setData(data as never);
  else if (fc) m.addSource(HEX, { type: 'geojson', data: data as never });
  if (!fc) return;
  if (!m.getLayer(HEX_LAYERS[0])) m.addLayer({ id: HEX_LAYERS[0], type: 'line', source: HEX, paint: { 'line-color': '#000', 'line-opacity': 0.5, 'line-width': ['case', ['get', 'main'], 4, 3] } });
  if (!m.getLayer(HEX_LAYERS[1])) m.addLayer({ id: HEX_LAYERS[1], type: 'line', source: HEX, paint: { 'line-color': '#fff', 'line-width': ['case', ['get', 'main'], 2, 1] } });
}

export interface LocWatchProps {
  state: AppState;
  update: (patch: Partial<AppState>) => void;
  mapInst: MLMap | null;
  lang: Lang;
  deps: LocDeps;
  /** A story is open: the map's clicks are the story's. */
  storyOpen: boolean;
}

export function LocWatch({ state, update, mapInst, lang, deps, storyOpen }: LocWatchProps) {
  const [line, setLine] = useState('');
  const latest = useRef({ state, deps, storyOpen, lang });
  latest.current = { state, deps, storyOpen, lang };
  useEffect(() => { say = (s) => setLine((prev) => (prev === s ? `${s} ` : s)); return () => { say = null; }; }, []);
  const place = state.home ? null : state.place;
  const h = heldLoc(place);
  const nearestState = h?.nearest;
  // A link with a point outside every place opens on the start screen (core/initial-state.ts): its place opens from
  // here, once, as a typed point would.
  useEffect(() => {
    const { state: s, deps: d } = latest.current;
    if (s.home && s.loc) openPoint(s.loc.lat, s.loc.lon, { ...d, home: true });
  }, []);
  // `loc` stays in the link only while a point's place is open (the way back to the globe drops it too).
  useEffect(() => { if (state.loc && !state.home && !isLocId(state.place)) update({ loc: undefined }); }, [state.loc, state.home, state.place, update]);
  // The card of a point is in the Stories panel: opened (not remembered) once per point.
  useEffect(() => { if (place && isLocId(place)) openPanel('stories', false); }, [place]);
  // The town, once per point; the result is said.
  useEffect(() => {
    if (!place || !isLocId(place)) return;
    const now = heldLoc(place);
    if (!now) return;
    if (now.nearest !== 'pending') { announce(locAnnouncement(now, lang)); void resolveBoundary(place); return; }
    void resolveNearest(place).then(() => resolveBoundary(place));   // its answer puts the place again: this effect runs once more and says it
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per point and per answer
  }, [place, nearestState]);
  // The map: a click outside the open place (or anywhere on a point's place), Enter under the crosshair.
  useEffect(() => {
    const m = mapInst;
    if (!m || state.home) return;
    const pick = (lng: number, lat: number) => {
      const { state: s, deps: d, storyOpen: busy } = latest.current;
      if (busy || s.home) return false;
      const p = places[s.place];
      if (p && !isLocId(p.id)) { const [w, so, e, n] = p.bbox; if (lng >= w && lng <= e && lat >= so && lat <= n) return false; }
      return !!openPoint(lat, lng, { ...d, home: false });
    };
    const click = (e: MapMouseEvent) => { pick(e.lngLat.lng, e.lngLat.lat); };
    const canvas = m.getCanvas();
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.altKey || e.ctrlKey || e.metaKey || e.target !== canvas) return;
      const c = m.getCenter();
      if (pick(c.lng, c.lat)) e.preventDefault();
    };
    // The crosshair at the centre while the map has the keyboard's focus, and the hint read with the map's name.
    const mark = document.createElement('div');
    mark.className = 'loc-crosshair';
    mark.setAttribute('aria-hidden', 'true');
    m.getContainer().appendChild(mark);
    const hint = document.createElement('span');
    hint.id = 'loc-map-hint';
    hint.className = 'visually-hidden';
    m.getContainer().appendChild(hint);
    const before = canvas.getAttribute('aria-describedby');
    canvas.setAttribute('aria-describedby', [before, hint.id].filter(Boolean).join(' '));
    m.on('click', click);
    canvas.addEventListener('keydown', key);
    return () => {
      m.off('click', click);
      canvas.removeEventListener('keydown', key);
      mark.remove(); hint.remove();
      if (before === null) canvas.removeAttribute('aria-describedby'); else canvas.setAttribute('aria-describedby', before);
    };
  }, [mapInst, state.home]);
  useEffect(() => {
    const el = document.getElementById('loc-map-hint');
    if (el) el.textContent = LOC_TEXT[lang][isLocId(state.place) ? 'mapHintLoc' : 'mapHint'];
  }, [lang, state.place, state.home, mapInst]);
  // The area of the point (the 2 km circle, named as a circle in the card), again after a new style.
  const lp = h?.lp ?? null;
  useEffect(() => {
    const m = mapInst;
    if (!m) return;
    const put = () => { try { drawArea(m, lp); } catch { /* the style is changing: the next styledata puts it */ } };
    // a new style (a theme, a second point's theme) drops the layers (the source may stay): put them back, only then
    const again = () => { if (lp) { try { if (m.getStyle() && drawingMissing(m, AREA, AREA_LAYERS)) drawArea(m, lp); } catch { /* not ready */ } } };
    put();
    m.on('styledata', again);
    return () => { m.off('styledata', again); try { if (m.getStyle()) drawArea(m, null); } catch { /* gone with the map */ } };
  }, [mapInst, lp]);
  // The still hexagons of the picked cell and its ring (no animation; the table in the card is their list alternative).
  useEffect(() => {
    const m = mapInst;
    if (!m) return;
    let last: GeoJSON.FeatureCollection | null = null;
    const put = () => { try { drawHexes(m, last); } catch { /* the style is changing: the next styledata puts it */ } };
    const off = subscribeHexes((fc) => { last = fc; put(); });
    const again = () => { if (last) { try { if (m.getStyle() && drawingMissing(m, HEX, HEX_LAYERS)) drawHexes(m, last); } catch { /* not ready */ } } };
    m.on('styledata', again);
    return () => { off(); m.off('styledata', again); try { if (m.getStyle()) drawHexes(m, null); } catch { /* gone with the map */ } };
  }, [mapInst]);
  // The footprints OpenStreetMap does not have (core/overture-buildings.ts), from map zoom 14, once their file is served.
  const overture = lp ? overtureResolution(lp.layers) : null;
  const overtureUrl = overture?.url ?? '';
  useEffect(() => {
    const m = mapInst;
    if (!m) return;
    const put = () => { try { drawOvertureBuildings(m, overture); } catch { /* the style is changing: the next styledata puts it */ } };
    const again = () => { try { if (m.getStyle() && overture && drawingMissing(m, OVB, [`${OVB}-fill`])) drawOvertureBuildings(m, overture); } catch { /* not ready */ } };
    put();
    m.on('styledata', again);
    return () => { m.off('styledata', again); try { if (m.getStyle()) drawOvertureBuildings(m, null); } catch { /* gone with the map */ } };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the file's url is the key
  }, [mapInst, overtureUrl]);
  return <p className="visually-hidden" role="status" aria-live="polite">{line}</p>;
}

// ---- the card ----

export function LocPointForm({ lang, deps, compact = false }: { lang: Lang; deps: LocDeps; compact?: boolean }) {
  const t = LOC_TEXT[lang];
  const id = useId();
  const [value, setValue] = useState('');
  const [bad, setBad] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const loc: Loc | null = parseLoc(value);
    if (!loc) { setBad(true); return; }
    setBad(false);
    openPoint(loc.lat, loc.lon, deps);
  };
  return (
    <form className={`loc-pick${compact ? ' is-compact' : ''}`} onSubmit={submit} aria-labelledby={`${id}-h`} noValidate>
      <h3 id={`${id}-h`} className="loc-pick-h">{t.pick}</h3>
      <label htmlFor={`${id}-f`}>{t.field}</label>
      <div className="loc-pick-row">
        <input id={`${id}-f`} type="text" inputMode="decimal" autoComplete="off" spellCheck={false} placeholder="46.7712, 23.5923"
          value={value} onChange={(e) => { setValue(e.target.value); if (bad) setBad(false); }}
          aria-invalid={bad || undefined} aria-describedby={`${id}-hint${bad ? ` ${id}-bad` : ''}`} />
        <button type="submit" className="primary-action">{t.go}</button>
      </div>
      <p id={`${id}-hint`} className="small muted">{t.hint}</p>
      {bad && <p id={`${id}-bad`} className="small loc-pick-bad" role="alert">{t.bad}</p>}
    </form>
  );
}

export interface LocPanelProps {
  placeId: string;
  lang: Lang;
  deps: LocDeps;
  /** Opens a story in the existing Story / Play (the start card's Play: Story, the tour paused). */
  onStory: (s: Story) => void;
}

export function LocPanel({ placeId, lang, deps, onStory }: LocPanelProps) {
  const t = LOC_TEXT[lang];
  const h = heldLoc(placeId);
  const head = useRef<HTMLHeadingElement>(null);
  const [none, setNone] = useState(false);   // App keys the card by the place: a new point starts clean
  const [noOther, setNoOther] = useState<{ en: string; ro: string }[] | null>(null);
  const alt = useRef(0);
  if (!h) return null;
  const { lp } = h;
  const onFirstTour = async () => {
    // The shares of the area, read from the planet class tiles (core/loc-figures.ts): only for a layer that is served
    // as a raster PMTiles file (none is yet: then nothing is requested and the tour is built at once).
    const s = firstTour(lp, await locFiguresFor(lp));
    if (!s) { setNone(true); announce(t.tourNone); return; }
    announce(t.tourOpened(lp.place.name[lang]));
    onStory(s);
  };
  // both flags: `?f=loc` brought us here, `?f=generator` is the existing generator flag (never read in the public build)
  const genOn = import.meta.env.VITE_PUBLIC !== '1' && GENERATOR_FLAG.enabled;
  const onAnother = async () => {
    const r = await anotherTour(lp, ++alt.current, await locFiguresFor(lp));
    if ('story' in r) { setNoOther(null); announce(t.anotherOpened(lp.place.name[lang])); onStory(r.story); return; }
    setNoOther(r.why); announce(t.anotherNone);
  };
  // The card brings the Stories panel's own frame, as the story list does (ui/StoryPanel.tsx `panel stories`): the
  // simple interface's Stories region is `display: contents` and frames nothing, so an unframed card sat in the
  // page's flow under the map, open but never seen.
  return (
    <aside className="panel stories loc-frame" aria-labelledby="loc-panel-h">
    <div className="loc-panel">
      <p className="small muted loc-kicker">{t.region}</p>
      <h2 id="loc-panel-h" ref={head} tabIndex={-1}>{lp.place.name[lang]}</h2>
      <p className="small"><span className="muted">{t.coords}:</span> <span className="mono">{locText(lp.loc)}</span> <span className="visually-hidden">({formatLoc(lp.loc)})</span></p>
      <p className="small">{nearLine(h, lang)}</p>
      <p className="small"><span className="muted">{t.area}:</span> {lp.boundary.label[lang]}</p>
      <div className="loc-tour">
        <button type="button" className="primary-action loc-first-tour" onClick={onFirstTour} aria-describedby="loc-tour-note">{t.firstTour}</button>
        <p id="loc-tour-note" className="small muted">{t.firstTourNote}</p>
        {none && <p className="small">{t.tourNone}</p>}
        {genOn && (
          <>
            <button type="button" className="loc-another-story" onClick={onAnother} aria-describedby="loc-another-note">{t.another}</button>
            <p id="loc-another-note" className="small muted">{t.anotherNote}</p>
            {noOther && <div className="small" role="status"><p>{t.anotherNone}</p><ul>{noOther.map((w, i) => <li key={i}>{w[lang]}</li>)}</ul></div>}
          </>
        )}
      </div>
      <H3Panel lp={lp} lang={lang} />
      <h3 className="loc-sub">{t.layers}</h3>
      <PlanetLayers rows={planetRows(lp.layers, lang)} lang={lang} />
      <h3 className="loc-sub">{t.credits}</h3>
      <PlanetCredits credits={planetCredits(lp.layers, lang)} lang={lang} />
      <LocPointForm lang={lang} deps={deps} compact />
    </div>
    </aside>
  );
}
