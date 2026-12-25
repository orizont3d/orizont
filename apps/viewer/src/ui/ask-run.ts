// The query service first (core/ask-api.ts: GraphQL, live), then its recorded answer (data/<place>/ask-fixtures/,
// refused when the data changed), and only then the local rule (core/ask.ts, the straight line alone), each answer
// saying which one gave it; a part the rules do not recognise is asked back, never guessed. The answer on the map:
// its circle, its walked zone, its places, the view fitted to them.
import { useEffect, useRef, useState } from 'react';
import type * as GeoJSON from 'geojson';
import type { FeatureCollection, Point } from 'geojson';
import type { Map as MLMap } from 'maplibre-gl';
import { prefersReducedMotion } from '../core/motion';
import type { Lang, Place } from '../core/types';
import type { Manifest } from '@orizont3d/data/manifest';
import { answer, KINDS, parse, plainDashes, type Entry, type Hit, type Query } from '../core/ask';
import { askLive, askRecorded, geo, type AskAnswer } from '../core/ask-api';
import { ASK_ACCENT, ASK_CASING, ASK_RING_FAR, ASK_RING_NEAR } from '../core/ask-clip';
import { labelText } from '../map/ask-look';
import { panelPadding } from './SearchPanel';
import { countKind, distText, serviceOnly } from '../core/search-ask';
import type { Pt } from '../core/place-card';
import { putGeoJson } from '../map/geojson-source';
import { placeFile } from './place-card-data';
import { EXT_SEARCH_FLAG, FLAG_DATA, extQuestion } from '../core/cautare-extinsa-flag';
import { listedFile } from '@orizont3d/data/data';
import { answerExt, loadBuyWords, parseExt, type BuyRow, type ExtAnswer, type PlaceRows, type StopRow } from '../core/search-extinsa';

import { text } from '../i18n';
export const ASK_T = {
  ro: { title: 'Întreabă harta', label: 'Întrebare', hint: 'Forma: câte <ce> sunt la <număr> minute (sau m, km) de mers de <loc>. Ce: spitale, clinici, cabinete medicale, școli, grădinițe, muzee, teatre, biblioteci, cinematografe, centre de artă (sau grupurile: locuri de sănătate, școli și grădinițe, locuri de cultură).', ask: 'Răspunde', close: 'Închide', loading: 'Se încarcă datele...', failed: 'Datele locului nu s-au încărcat: fără răspuns (nimic ghicit).',
    missing: { kind: `Regula locală de rezervă nu a recunoscut ce să număr. Ea știe doar: ${KINDS.map((k) => k.label.ro).join(', ')}. Restul tipurilor OSM le citește doar serviciul de întrebări.`, distance: 'Lipsește distanța: de exemplu "la 10 minute" sau "la 500 m".', place: 'Lipsește locul: de exemplu "de Piața Unirii".', 'unknown-place': (h: string) => `"${h}" nu e în gazetteer-ul OSM al locului. Încearcă alt nume (sugestiile arată ce există).` } as Record<string, string | ((h: string) => string)>,
    result: (n: number, k: string, m: number, p: string) => `${countKind(n, k, 'ro')} la cel mult ${distText(m, 'ro')} în linie dreaptă de ${p}.`, name: 'Nume', kind: 'Tip', m: 'Distanță (m)', unnamed: '(fără nume în OSM)', table: 'Locurile găsite',
    source: (d: string) => `Sursa: OpenStreetMap (locurile și gazetteer-ul).${d ? ` ${d}.` : ''}`, example: 'câte școli sunt la 10 minute de mers de Piața Mihai Viteazu', suggestions: 'Sugestii',
    live: 'Răspuns de la serviciul de interogare.', recorded: 'Răspuns înregistrat al serviciului de interogare.', local: 'Rezervă: serviciul de întrebări nu răspunde acum, deci acesta e răspunsul regulii locale din browser (doar linia dreaptă, doar tipurile zilei 10). Răspunsul complet vine de la serviciu.', unknown: 'Nu am înțeles tot; spune mai precis:', how: 'Cum a fost obținut', query: 'Interogarea rulată', roles: { place: 'de unde', what: 'ce', distance: 'cât de departe' } as Record<string, string>, counts: (c: number | null, w: number | null) => [c !== null ? `${c} în linie dreaptă` : null, w !== null ? `${w} în izocrona pe jos (pe rețeaua de străzi, 4,5 km/h, estimată)` : null].filter(Boolean).join(', ') },
  en: { title: 'Ask the map', label: 'The question', hint: 'Form: how many <what> within <number> minutes (or m, km) walk of <place>. What: hospitals, clinics, doctors, schools, kindergartens, museums, theatres, libraries, cinemas, arts centers (or the groups: health places, schools and kindergartens, places of culture).', ask: 'Answer', close: 'Close', loading: 'Loading the data...', failed: 'The place data did not load: no answer (nothing guessed).',
    missing: { kind: `The local fallback rule did not recognize what to count. It knows only: ${KINDS.map((k) => k.label.en).join(', ')}. Every other OSM type is read by the question service only.`, distance: 'The distance is missing: for example "within 10 minutes" or "within 500 m".', place: 'The place is missing: for example "of Piata Unirii".', 'unknown-place': (h: string) => `"${h}" is not in the place's OSM gazetteer. Try another name (the suggestions show what exists).` } as Record<string, string | ((h: string) => string)>,
    result: (n: number, k: string, m: number, p: string) => `${countKind(n, k, 'en')} within ${distText(m, 'en')} in a straight line of ${p}.`, name: 'Name', kind: 'Kind', m: 'Distance (m)', unnamed: '(no name in OSM)', table: 'The places found',
    source: (d: string) => `Source: OpenStreetMap (the places and the gazetteer).${d ? ` ${d}.` : ''}`, example: 'how many schools within 10 minutes walk of Piata Mihai Viteazu', suggestions: 'Suggestions',
    live: 'Answered by the query service.', recorded: 'A recorded answer of the query service.', local: 'Fallback: the question service does not answer now, so this is the browser\'s local rule. The full answer comes from the service.', unknown: 'Not everything was understood; please say more precisely:', how: 'How it got it', query: 'The query it ran', roles: { place: 'from where', what: 'what', distance: 'how far' } as Record<string, string>, counts: (c: number | null, w: number | null) => [c !== null ? `${c} in a straight line` : null, w !== null ? `${w} in the walking isochrone (on the street network, 4.5 km/h, estimated)` : null].filter(Boolean).join(', ') },
};

const ROUTE = 'fx:ask-route', ROUTE_CASE = 'fx:ask-route-case';
const SRC = 'ask', FILL = 'fx:ask-area', EDGE = 'fx:ask-edge', PTS = 'fx:ask-points', FROM = 'fx:ask-from', ZONE = 'fx:ask-zone', ZONE_EDGE = 'fx:ask-zone-edge', RING = 'fx:ask-ring', RING_CASE = 'fx:ask-ring-case', RING_EDGE = 'fx:ask-ring-edge', EDGE_CASE = 'fx:ask-edge-case', LABEL = 'fx:ask-label';

/** A circle of `m` metres around `c` as a 64-sided polygon. */
function circle(c: Pt, m: number): Pt[] {
  const k = 111320, out: Pt[] = [];
  for (let i = 0; i <= 64; i++) { const a = (i / 64) * 2 * Math.PI; out.push([c[0] + (m * Math.cos(a)) / (k * Math.cos((c[1] * Math.PI) / 180)), c[1] + (m * Math.sin(a)) / k]); }
  return out;
}

export type LocalResult = { q: Query; hits: Hit[] } | { error: string; code?: string; heard?: string } | 'loading' | null;

/** Romanian's "de" between a number and its noun (20 de școli, 101 școli, 120 de școli): when the last two digits are
 *  0 (and n > 0) or 20 and over. */
export const roDe = (n: number) => { const r = Math.abs(n) % 100; return n !== 0 && (r === 0 || r >= 20) ? ' de' : ''; };
export interface Served { a: AskAnswer; mode: 'live' | 'recorded' }

/** One question's run on the map. `recordedOnly`: the film (?film=ask) never asks the live service. */
export function useAskRun({ map, place, lang, manifest, color, recordedOnly = false, gazetteer }: { map: MLMap; place: Place; lang: Lang; manifest: Manifest | null; color: string; recordedOnly?: boolean; /** The place's gazetteer when the caller has it (else read here). */ gazetteer?: Entry[] | null }) {
  const t = ASK_T[lang];
  const [gaz, setGaz] = useState<Entry[] | null>(null);
  const [result, setResult] = useState<LocalResult>(null);
  const [served, setServed] = useState<Served | null>(null);
  const [localNote, setLocalNote] = useState(false);
  const [ext, setExt] = useState<ExtAnswer | null>(null);

  useEffect(() => {
    if (gazetteer !== undefined) return;
    let alive = true;
    void placeFile(`data/${place.id}/gazetteer.json`).then((g) => { if (alive) setGaz(plainDashes(g) ?? []); });
    return () => { alive = false; };
  }, [place, gazetteer]);
  // The run reads the gazetteer of now (a question asked before it loaded waits for it), and only its latest run
  // may draw: an older answer that comes back late, or one after the panel closed, is dropped.
  const gazNow = useRef<Entry[] | null>(null);
  useEffect(() => { gazNow.current = gazetteer ?? gaz; });
  const seq = useRef(0), alive = useRef(true), ctl = useRef<AbortController | null>(null);
  // The live request is aborted when a newer question starts, on Clear and when the panel closes.
  useEffect(() => { alive.current = true; return () => { alive.current = false; ctl.current?.abort(); }; }, []);

  const addLayers = () => {
    // The story's look, the circle a dashed
    // accent line on its dark casing, the hits in the accent on a white ring, the rules named on the map.
    void color;
    if (!map.getLayer(FILL)) map.addLayer({ id: FILL, type: 'fill', source: SRC, filter: ['==', ['get', 'k'], 'area'], paint: { 'fill-color': ASK_ACCENT, 'fill-opacity': 0.04 } });
    if (!map.getLayer(EDGE_CASE)) map.addLayer({ id: EDGE_CASE, type: 'line', source: SRC, filter: ['==', ['get', 'k'], 'area'], layout: { 'line-join': 'round' }, paint: { 'line-color': ASK_CASING, 'line-width': 3.8, 'line-opacity': 0.8 } });
    if (!map.getLayer(EDGE)) map.addLayer({ id: EDGE, type: 'line', source: SRC, filter: ['==', ['get', 'k'], 'area'], layout: { 'line-join': 'round' }, paint: { 'line-color': ASK_ACCENT, 'line-width': 1.8, 'line-dasharray': [2, 2] } });
    // The walk's rings at half and one and a half of the minutes around the limit's own zone, the
    // story's ramp (core/ask-clip.ts), thin context, each edge on a casing, the limit's the widest.
    const ringColor = ['case', ['==', ['get', 'near'], 1], ASK_RING_NEAR, ASK_RING_FAR] as never;
    if (!map.getLayer(RING)) map.addLayer({ id: RING, type: 'fill', source: SRC, filter: ['==', ['get', 'k'], 'ring'], paint: { 'fill-color': ringColor, 'fill-opacity': 0.04 } });
    if (!map.getLayer(ZONE)) map.addLayer({ id: ZONE, type: 'fill', source: SRC, filter: ['==', ['get', 'k'], 'zone'], paint: { 'fill-color': ASK_ACCENT, 'fill-opacity': 0.14 } });
    if (!map.getLayer(RING_CASE)) map.addLayer({ id: RING_CASE, type: 'line', source: SRC, filter: ['==', ['get', 'k'], 'ring'], layout: { 'line-join': 'round' }, paint: { 'line-color': ASK_CASING, 'line-width': 2.4, 'line-opacity': 0.45 } });
    if (!map.getLayer(RING_EDGE)) map.addLayer({ id: RING_EDGE, type: 'line', source: SRC, filter: ['==', ['get', 'k'], 'ring'], layout: { 'line-join': 'round' }, paint: { 'line-color': ringColor, 'line-width': 1.1, 'line-opacity': 0.85 } });
    if (!map.getLayer(ZONE_EDGE)) map.addLayer({ id: ZONE_EDGE, type: 'line', source: SRC, filter: ['==', ['get', 'k'], 'zone'], layout: { 'line-join': 'round' }, paint: { 'line-color': ASK_ACCENT, 'line-width': 3.5 } });
    // The nearest one's walking route, the accent on its casing (the zone's look)
    if (!map.getLayer(ROUTE_CASE)) map.addLayer({ id: ROUTE_CASE, type: 'line', source: SRC, filter: ['==', ['get', 'k'], 'route'], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': ASK_CASING, 'line-width': 6, 'line-opacity': 0.8 } });
    if (!map.getLayer(ROUTE)) map.addLayer({ id: ROUTE, type: 'line', source: SRC, filter: ['==', ['get', 'k'], 'route'], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': ASK_ACCENT, 'line-width': 3.5 } });
    if (!map.getLayer(PTS)) map.addLayer({ id: PTS, type: 'circle', source: SRC, filter: ['==', ['get', 'k'], 'hit'], paint: { 'circle-radius': ['case', ['==', ['get', 'walk'], true], 7, 5], 'circle-color': ['case', ['==', ['get', 'walk'], true], ASK_ACCENT, '#55707b'], 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 } });
    if (!map.getLayer(FROM)) map.addLayer({ id: FROM, type: 'circle', source: SRC, filter: ['==', ['get', 'k'], 'from'], paint: { 'circle-radius': 7, 'circle-color': '#ffffff', 'circle-stroke-color': ASK_ACCENT, 'circle-stroke-width': 4 } });
    if (!map.getLayer(LABEL)) map.addLayer({ id: LABEL, type: 'symbol', source: SRC, filter: ['==', ['get', 'k'], 'label'], layout: { 'text-field': ['get', 't'], 'text-size': 14, 'text-font': ['Noto Sans Regular'], 'text-variable-anchor': ['bottom', 'top', 'right', 'left'], 'text-radial-offset': 0.3 }, paint: { 'text-color': '#06141b', 'text-halo-color': '#ffffff', 'text-halo-width': 1.8 } });
  };

  /** The service's answer on the map: its circle, its walk zone, its places; the view fitted to them. */
  const drawServed = (a: AskAnswer) => {
    const circ = geo<GeoJSON.Feature | GeoJSON.FeatureCollection>(a.circle), zone = geo<GeoJSON.Feature | GeoJSON.FeatureCollection>(a.zone), pts = geo<FeatureCollection>(a.features), route = geo<GeoJSON.Feature>(a.route);
    const lim = a.parsed?.minutes ?? null;
    const rings = (geo<FeatureCollection>(a.rings)?.features ?? []).filter((f) => Number(f.properties?.minutes) !== lim).reverse()
      .map((f) => ({ ...f, properties: { ...(f.properties ?? {}), k: 'ring', near: lim !== null && Number(f.properties?.minutes) < lim ? 1 : 0 } }));
    const feats = (g: GeoJSON.Feature | GeoJSON.FeatureCollection | null, k: string) => (!g ? [] : g.type === 'FeatureCollection' ? g.features : [g]).map((f) => ({ ...f, properties: { ...(f.properties ?? {}), k } }));
    const from = a.parsed?.place;
    // the rules named: "<m> m · straight line" at the top of the circle, "<min> min" at the bottom of the walk's ring
    const lg = (lang === 'ro' ? 'ro' : 'en') as 'en' | 'ro';
    const labels: GeoJSON.Feature[] = [];
    if (from && a.parsed?.meters) labels.push({ type: 'Feature', properties: { k: 'label', t: labelText('circle', a.parsed.meters, lg) }, geometry: { type: 'Point', coordinates: [from.lon, from.lat + a.parsed.meters / 111320] } });
    const zf = zone && zone.type !== 'FeatureCollection' ? zone : null;
    const outer = zf?.geometry?.type === 'Polygon' ? zf.geometry.coordinates[0] : zf?.geometry?.type === 'MultiPolygon' ? zf.geometry.coordinates.map((p) => p[0]).sort((x, y) => y.length - x.length)[0] : null;
    if (outer && lim !== null) { const low = outer.reduce((m, c) => (c[1] < m[1] ? c : m), outer[0]); labels.push({ type: 'Feature', properties: { k: 'label', t: labelText('zone', lim, lg) }, geometry: { type: 'Point', coordinates: low } }); }
    putGeoJson(map, SRC, { type: 'FeatureCollection', features: [...feats(circ, 'area'), ...rings, ...feats(zone, 'zone'), ...feats(route, 'route'), ...labels, ...(pts?.features ?? []).map((f) => ({ ...f, properties: { ...(f.properties ?? {}), k: 'hit' } })),
      ...(from ? [{ type: 'Feature' as const, properties: { k: 'from' }, geometry: { type: 'Point' as const, coordinates: [from.lon, from.lat] } }] : [])] });
    addLayers();
    const near = route?.geometry.type === 'LineString' ? route.geometry.coordinates : null;
    if (from && near) { const xs = near.map((c) => c[0]), ys = near.map((c) => c[1]); map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: panelPadding(map.getContainer()), maxZoom: 18, duration: prefersReducedMotion() ? 0 : 1200 }); }
    else if (from) { const m = a.parsed?.meters ?? 750, dy = m / 111320, dx = dy / Math.cos((from.lat * Math.PI) / 180); map.fitBounds([[from.lon - dx, from.lat - dy], [from.lon + dx, from.lat + dy]], { padding: panelPadding(map.getContainer()), duration: prefersReducedMotion() ? 0 : 1200 }); }
  };

  /** The extension's answer on the map: the start, its places; the view fitted to them. */
  const drawExt = (a: ExtAnswer) => {
    const pts = a.rows.map((r) => ({ type: 'Feature' as const, properties: { k: 'hit', walk: true }, geometry: { type: 'Point' as const, coordinates: r.at } }));
    putGeoJson(map, SRC, { type: 'FeatureCollection', features: [...pts, ...(a.from ? [{ type: 'Feature' as const, properties: { k: 'from' }, geometry: { type: 'Point' as const, coordinates: a.from } }] : [])] });
    addLayers();
    const all = [...a.rows.map((r) => r.at), ...(a.from ? [a.from] : [])];
    if (!all.length) return;
    const xs = all.map((c) => c[0]), ys = all.map((c) => c[1]), pad = 0.002;
    map.fitBounds([[Math.min(...xs) - pad, Math.min(...ys) - pad], [Math.max(...xs) + pad, Math.max(...ys) + pad]], { padding: panelPadding(map.getContainer()), maxZoom: 17, duration: prefersReducedMotion() ? 0 : 1200 });
  };

  const clear = () => { ctl.current?.abort(); seq.current++; if (map.getSource(SRC)) putGeoJson(map, SRC, { type: 'FeatureCollection', features: [] }); setServed(null); setResult(null); setLocalNote(false); setExt(null); };

  /** `me`: the person's location, given only after they pressed "Use my location" (kept in the page, sent only with
   *  this question). The map's centre goes with every live question, for "here". */
  const run = async (q: string, me?: { lon: number; lat: number } | null) => {
    const my = ++seq.current, current = () => alive.current && my === seq.current;
    ctl.current?.abort(); const abort = new AbortController(); ctl.current = abort;
    setServed(null); setLocalNote(false); setExt(null);
    // A new question clears the last answer's drawing: a question it cannot read leaves nothing on the map.
    if (map.getSource(SRC)) putGeoJson(map, SRC, { type: 'FeatureCollection', features: [] });
    setResult('loading');
    // What is sold where, by bus, the price, answered in the browser from the place's files by fixed rules; a question
    // the rules do not read goes on the usual way below (asked back).
    if (EXT_SEARCH_FLAG.enabled && !recordedOnly && extQuestion(q)) {
      await loadBuyWords();
      if (!current()) return;
      let g = gazNow.current;
      for (let i = 0; !g && i < 50; i++) { await new Promise((r) => setTimeout(r, 100)); if (!current()) return; g = gazNow.current; }
      // a file the place's manifest does not list is never asked for
      const own = (f: string) => (listedFile(place.id, f) === false ? Promise.resolve(null) : placeFile(`data/${place.id}/${f}`));
      const stops = (await own(FLAG_DATA.entries['transit-lines'])) as PlaceRows<StopRow> | null;
      if (!current()) return;
      const p = parseExt(q, g ?? [], { stops: stops?.rows });
      if (p) {
        const buy = p.kind === 'buy' ? ((await own(FLAG_DATA.entries['buy-places'])) as PlaceRows<BuyRow> | null) : null;
        if (!current()) return;
        if ((p.kind === 'buy' && !buy) || ((p.kind === 'bus-between' || p.kind === 'line-stop') && !stops)) { setResult({ error: t.failed }); return; }
        const a = answerExt(p, lang, { buy, stops }, q);
        setResult(null); setExt(a);
        drawExt(a);
        return;
      }
    }
    const centre = map.getCenter();
    const live = recordedOnly ? { ok: false as const } : await askLive(q, lang, abort.signal, fetch, undefined, { place: place.id, here: { lon: centre.lng, lat: centre.lat }, me: me ?? null });
    if (!current()) return;
    const got = live.ok ? { a: live.value, mode: 'live' as const } : await askRecorded(place.id, q, manifest, (p) => placeFile(p)).then((a) => (a ? { a, mode: 'recorded' as const } : null));
    if (!current()) return;
    if (got) {
      setServed(got); setResult(null);
      if (!got.a.unknown?.length) drawServed(got.a);
      return;
    }
    if (recordedOnly) { setResult({ error: text(lang, 'story.theRecordedAnswerIsMissing') }); return; }
    setLocalNote(true);
    // A kind only the service counts (pharmacies, parks, stops): the local rule has no data for it, nothing guessed.
    if (serviceOnly(q)) { setResult({ error: text(lang, 'story.onlyTheQueryServiceCounts') }); return; }
    let g = gazNow.current;
    for (let i = 0; !g && i < 50; i++) { await new Promise((r) => setTimeout(r, 100)); if (!current()) return; g = gazNow.current; }
    if (!g) { setResult({ error: t.failed }); return; }
    const p = parse(q, lang, g);
    if (!p.ok) { const m = t.missing[p.missing]; setResult({ error: typeof m === 'function' ? m(p.heard ?? '') : m, code: p.missing, heard: p.heard }); return; }
    const fc = (place.sources.services ? await placeFile(place.sources.services.url) : null) as FeatureCollection | null;
    if (!current()) return;
    if (!fc) { setResult({ error: t.failed }); return; }
    const hits = answer(p.q, fc.features.filter((f) => f.geometry.type === 'Point').map((f) => ({ id: String(f.properties?.id), name: (f.properties?.name as string) ?? null, kind: String(f.properties?.kind), at: (f.geometry as Point).coordinates as Pt })));
    setResult({ q: p.q, hits });
    const c: Pt = [p.q.place[1], p.q.place[2]];
    const byId = new Map(fc.features.map((f) => [String(f.properties?.id), f]));
    putGeoJson(map, SRC, { type: 'FeatureCollection', features: [
      { type: 'Feature', properties: { k: 'area' }, geometry: { type: 'Polygon', coordinates: [circle(c, p.q.metres)] } },
      { type: 'Feature', properties: { k: 'from' }, geometry: { type: 'Point', coordinates: c } },
      ...hits.map((h) => ({ type: 'Feature' as const, properties: { k: 'hit' }, geometry: byId.get(h.id)!.geometry })),
    ] });
    addLayers();
    const ring = circle(c, p.q.metres);
    const xs = ring.map((r) => r[0]), ys = ring.map((r) => r[1]);
    map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: panelPadding(map.getContainer()), duration: prefersReducedMotion() ? 0 : 1200 });
  };
  useEffect(() => () => { for (const id of [LABEL, FROM, PTS, ROUTE, ROUTE_CASE, ZONE_EDGE, RING_EDGE, RING_CASE, ZONE, RING, EDGE, EDGE_CASE, FILL]) if (map.getLayer(id)) map.removeLayer(id); if (map.getSource(SRC)) map.removeSource(SRC); }, [map]);

  return { run, clear, served, result, localNote, ext, gaz: gazetteer ?? gaz };
}

