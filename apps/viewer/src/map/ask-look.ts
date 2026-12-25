// The question's answer on the map (core/ask-clip.ts gives the frame): the square's point and its name, the schools,
// the 750 m circle growing from the centre, the schools inside lit in groups and the others faded, then the circle
// moving point by point onto the zone walked in 10 minutes, the exact zone in at the end. The answer is the query
// service's recorded one (core/ask-clip.ts askAnswer: its place, its circle and walk flags per school, its zone); the
// schools drawn before the count are the data's (data/<place>/school-walk.geojson, the pipeline's school-walk step on
// sources/school_reach.py, which the service also runs). Nothing here is drawn by hand; without the answer only the
// schools show (nothing lit, no circle, no zone).
import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl';
import type { Feature, FeatureCollection, Polygon, MultiPolygon, Point } from 'geojson';
import type { Place } from '../core/types';
import { dataUrl } from '@orizont3d/data/data';
import { ASK_ACCENT, ASK_CASING, ASK_OUT, ASK_RING_FAR, ASK_RING_NEAR, askAnswer, circleRing, onAsk, radialProfile, type AskFrame } from '../core/ask-clip';
import { geo, type AskAnswer } from '../core/ask-api';

const RING = 'fx:ask10-ring', RING_CASE = 'fx:ask10-ring-case', RING_LINE = 'fx:ask10-ring-line', ZONE_CASE = 'fx:ask10-zone-case', LABEL = 'fx:ask10-label';
const SRC = 'fx:ask10', AREA = 'fx:ask10-area', AREA_CASE = 'fx:ask10-area-case', AREA_LINE = 'fx:ask10-area-line', ZONE = 'fx:ask10-zone', ZONE_LINE = 'fx:ask10-zone-line', PTS = 'fx:ask10-schools', FROM = 'fx:ask10-from', FROM_LABEL = 'fx:ask10-from-label';
const LAYERS = [RING, AREA, ZONE, RING_CASE, RING_LINE, AREA_CASE, AREA_LINE, ZONE_CASE, ZONE_LINE, PTS, FROM, FROM_LABEL, LABEL];

export interface AskData { origin: [number, number]; name: string; circleM: number | null; schools: { id: string; at: [number, number]; m: number; circle: boolean; walk: boolean }[]; zone: [number, number][][][]; profile: number[];
  /** The other rings of the walk (half and one and a half of the minutes; the limit's own is `zone`). */
  rings: { m: number; near: boolean; polys: [number, number][][][] }[];
  /** The answer's minutes (the zone's own ring), null without an answer. */
  minutes: number | null }

/** The data's schools with the answer's flags (by id), its place, circle and zone; without an answer the schools
 *  alone (no flag set, no circle, no zone). Pure. */
export function readAskData(fc: FeatureCollection, answer: AskAnswer | null): AskData | null {
  const originF = fc.features.find((f) => f.properties?.k === 'origin') as Feature<Point> | undefined;
  const place = answer?.parsed?.place;
  const c = (place ? [place.lon, place.lat] : originF?.geometry.coordinates) as [number, number] | undefined;
  if (!c) return null;
  const flags = new Map<string, { circle: boolean; walk: boolean; at: [number, number]; m: number }>();
  for (const f of geo<FeatureCollection>(answer?.features)?.features ?? []) flags.set(String(f.properties?.id), { circle: !!f.properties?.circle, walk: !!f.properties?.walk, at: (f.geometry as Point).coordinates as [number, number], m: Number(f.properties?.m) });
  const schools = fc.features.filter((f) => f.properties?.k === 'school').map((f) => {
    const id = String(f.properties?.id), fl = flags.get(id);
    return { id, at: (f.geometry as Point).coordinates as [number, number], m: Number(f.properties?.m), circle: !!fl?.circle, walk: !!fl?.walk };
  });
  // An answered school the data's file does not hold (none today) is still drawn.
  for (const [id, fl] of flags) if (!schools.some((x) => x.id === id)) schools.push({ id, ...fl });
  schools.sort((a, b) => a.m - b.m);
  const polys = (g: Polygon | MultiPolygon | null | undefined) => (!g ? [] : (g.type === 'Polygon' ? [g.coordinates] : g.coordinates) as [number, number][][][]);
  const zf = geo<Feature<Polygon | MultiPolygon>>(answer?.zone);
  const zone = polys(zf?.geometry);
  // The rings from the answer (the service); an answer recorded before them takes the pipeline's own rings, only
  // when they are drawn from the same point (within 5 m), never another place's.
  const minutes = answer?.parsed?.minutes ?? null;
  const served = geo<FeatureCollection<Polygon | MultiPolygon>>(answer?.rings)?.features ?? [];
  const o = originF?.geometry.coordinates;
  const same = !!o && Math.hypot((o[0] - c[0]) * 111320 * Math.cos((c[1] * Math.PI) / 180), (o[1] - c[1]) * 111320) <= 5;
  const fromData = same ? (fc.features.filter((f) => f.properties?.k === 'ring') as Feature<Polygon | MultiPolygon>[]) : [];
  const rings = (served.length ? served : fromData).map((f) => ({ m: Number(f.properties?.minutes), near: minutes !== null && Number(f.properties?.minutes) < minutes, polys: polys(f.geometry) }))
    .filter((x) => x.polys.length && x.m !== minutes).sort((a, b) => a.m - b.m);
  const outer = zone.map((p) => p[0]).sort((a, b) => b.length - a.length)[0];
  return { origin: c, name: place?.name ?? String(originF?.properties?.name ?? ''), circleM: answer?.parsed?.meters ?? null, schools, zone, profile: outer ? radialProfile(outer, c) : [], rings: answer ? rings : [], minutes: answer ? minutes : null };
}

/** What the map shows for a frame, as GeoJSON with a state per school: 'lit', 'base' (in the accent, not yet
 *  counted), 'wait' (inside, its group not yet lit), 'out' (left out by the answer, faded). Pure. */
export function askFeatures(d: AskData, r: AskFrame['map']): FeatureCollection {
  const nCircle = d.schools.filter((s) => s.circle).length;
  const litN = Math.round(r.lit * nCircle);
  const counting = (r.lit > 0 || r.walk > 0) && d.circleM !== null;
  const inCircle = d.schools.filter((s) => s.circle);
  const lit = new Set(inCircle.slice(0, litN));
  // No morph; the circle stays (a ghost once the zone is in), the walked zone drawn apart.
  const zoneIn = d.zone.length ? r.walk : 0;
  const ring = d.circleM === null ? null : circleRing(d.origin, d.circleM, r.circle);
  const state = (s: AskData['schools'][number]) => {
    if (!counting) return 'base';
    if (r.walk >= 0.5) return s.walk ? 'lit' : 'out';
    return lit.has(s) ? 'lit' : s.circle ? 'wait' : 'out';
  };
  return { type: 'FeatureCollection', features: [
    ...(ring ? [{ type: 'Feature' as const, properties: { k: 'area' }, geometry: { type: 'Polygon' as const, coordinates: [ring] } }] : []),
    // the far ring first, so the nearer ones draw over it
    ...[...d.rings].reverse().flatMap((rg) => rg.polys.map((p) => ({ type: 'Feature' as const, properties: { k: 'ring', m: rg.m, near: rg.near ? 1 : 0 }, geometry: { type: 'Polygon' as const, coordinates: p } }))),
    ...d.zone.map((p) => ({ type: 'Feature' as const, properties: { k: 'zone', a: zoneIn }, geometry: { type: 'Polygon' as const, coordinates: p } })),
    ...d.schools.map((s) => ({ type: 'Feature' as const, properties: { k: 'school', s: state(s) }, geometry: { type: 'Point' as const, coordinates: s.at } })),
    { type: 'Feature', properties: { k: 'from', name: d.name }, geometry: { type: 'Point', coordinates: d.origin } },
    ...labels(d, zoneIn, r.lang),
  ] };
}

const LABEL_TEXT = { line: { en: 'straight line', ro: 'linie dreaptă' } };

/** The two rules named on the map once the walk is in: "<m> m · straight line" at the top of
 *  the dashed circle, "<min> min" at the bottom of the walk's own ring; both from the answer (its metres and minutes),
 *  none on the 5 and 15 minute rings. Pure. */
export function labels(d: AskData, zoneIn: number, lang: 'en' | 'ro'): Feature[] {
  if (zoneIn <= 0) return [];
  const out: Feature[] = [];
  if (d.circleM !== null) {
    const top: [number, number] = [d.origin[0], d.origin[1] + d.circleM / 111320];
    out.push({ type: 'Feature', properties: { k: 'label', role: 'circle', t: labelText('circle', d.circleM, lang) }, geometry: { type: 'Point', coordinates: top } });
  }
  const outer = d.zone.map((p) => p[0]).sort((a, b) => b.length - a.length)[0];
  if (outer && d.minutes !== null) {
    const low = outer.reduce((a, c) => (c[1] < a[1] ? c : a), outer[0]);
    out.push({ type: 'Feature', properties: { k: 'label', role: 'zone', t: labelText('zone', d.minutes, lang) }, geometry: { type: 'Point', coordinates: low } });
  }
  return out;
}

/** The label's words in a language: numbers from the answer, formatted for it. */
export const labelText = (role: 'circle' | 'zone', v: number, lang: 'en' | 'ro') =>
  role === 'circle' ? `${new Intl.NumberFormat(lang === 'ro' ? 'ro-RO' : 'en-US').format(v)} m · ${LABEL_TEXT.line[lang]}` : `${new Intl.NumberFormat(lang === 'ro' ? 'ro-RO' : 'en-US').format(v)} min`;

export function wireAsk(m: MLMap, placeOf: () => Place | undefined) {
  const cache = new Map<string, Promise<FeatureCollection | null>>();
  const read = new Map<string, { a: AskAnswer | null; d: AskData | null }>();
  let pending = false, last: AskFrame | null = null, seq = 0;
  onAsk((r) => { last = r; void apply(r); });
  async function apply(r: AskFrame | null) {
    const place = placeOf(); if (!place) return;
    if (!m.getStyle()) { if (!pending) { pending = true; m.once('idle', () => { pending = false; void apply(last); }); } return; }
    if (!r) { for (const id of LAYERS) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', 'none'); return; }
    const my = ++seq;
    let p = cache.get(place.id);
    if (!p) { p = fetch(dataUrl(`data/${place.id}/school-walk.geojson`)).then((x) => (x.ok ? x.json() : null)).catch(() => null); cache.set(place.id, p); }
    const fc0 = await p;
    if (my !== seq || !fc0) return;
    const a = askAnswer(r.map.lang), key = `${place.id}|${r.map.lang}`;
    let rd = read.get(key);
    if (!rd || rd.a !== a) { rd = { a, d: readAskData(fc0, a) }; read.set(key, rd); }
    const d = rd.d;
    if (!d) return;
    const fc = askFeatures(d, r.map);
    if (!m.getSource(SRC)) m.addSource(SRC, { type: 'geojson', data: fc });
    else (m.getSource(SRC) as GeoJSONSource).setData(fc);
    if (!m.getLayer(AREA)) {
      const is = (k: string) => ['==', ['get', 'k'], k] as never;
      // A sequential ramp of falling lightness (light amber near, the
      // day's accent at the limit, dark plum far), so the order reads without hue (colour-blind safe); each edge on the
      // dark casing (3:1 on any ground), the limit's own edge the widest.
      const ringColor = ['case', ['==', ['get', 'near'], 1], ASK_RING_NEAR, ASK_RING_FAR] as never;
      m.addLayer({ id: RING, type: 'fill', source: SRC, filter: is('ring'), paint: { 'fill-color': ringColor, 'fill-opacity': 0 } });
      m.addLayer({ id: AREA, type: 'fill', source: SRC, filter: is('area'), paint: { 'fill-color': ASK_ACCENT, 'fill-opacity': 0 } });
      m.addLayer({ id: ZONE, type: 'fill', source: SRC, filter: is('zone'), paint: { 'fill-color': ASK_ACCENT, 'fill-opacity': 0 } });
      // The edge on a dark casing, so it holds 3:1 on any ground.
      // The 5 and 15 minute rings are context: thin, on a thin casing, almost no fill; the
      // limit's own ring dominates (the widest edge on its casing, the translucent fill), so they never read as three
      // counted zones.
      m.addLayer({ id: RING_CASE, type: 'line', source: SRC, filter: is('ring'), layout: { 'line-join': 'round' }, paint: { 'line-color': ASK_CASING, 'line-width': 2.4, 'line-opacity': 0 } });
      m.addLayer({ id: RING_LINE, type: 'line', source: SRC, filter: is('ring'), layout: { 'line-join': 'round' }, paint: { 'line-color': ringColor, 'line-width': 1.1, 'line-opacity': 0 } });
      m.addLayer({ id: AREA_CASE, type: 'line', source: SRC, filter: is('area'), layout: { 'line-join': 'round' }, paint: { 'line-color': ASK_CASING, 'line-width': 5, 'line-opacity': 0 } });
      m.addLayer({ id: AREA_LINE, type: 'line', source: SRC, filter: is('area'), layout: { 'line-join': 'round' }, paint: { 'line-color': ASK_ACCENT, 'line-width': 2.5, 'line-opacity': 0 } });
      m.addLayer({ id: ZONE_CASE, type: 'line', source: SRC, filter: is('zone'), layout: { 'line-join': 'round' }, paint: { 'line-color': ASK_CASING, 'line-width': 6, 'line-opacity': 0 } });
      m.addLayer({ id: ZONE_LINE, type: 'line', source: SRC, filter: is('zone'), layout: { 'line-join': 'round' }, paint: { 'line-color': ASK_ACCENT, 'line-width': 3.5, 'line-opacity': 0 } });
      m.addLayer({ id: PTS, type: 'circle', source: SRC, filter: is('school'), paint: {
        // A school left out is a hollow grey ring (a second cue besides its strength): the shape
        // tells it from the counted ones without colour.
        'circle-radius': ['match', ['get', 's'], 'lit', 8, 'out', 5, 6],
        'circle-color': ['match', ['get', 's'], 'out', ASK_OUT, ASK_ACCENT],
        'circle-stroke-color': ['match', ['get', 's'], 'lit', '#ffffff', 'out', ASK_OUT, ASK_CASING],
        'circle-stroke-width': ['match', ['get', 's'], 'lit', 2.5, 'out', 2, 1.2],
        'circle-opacity': 0, 'circle-stroke-opacity': 0,
      } });
      m.addLayer({ id: FROM, type: 'circle', source: SRC, filter: is('from'), paint: { 'circle-radius': 7, 'circle-color': '#ffffff', 'circle-stroke-color': ASK_ACCENT, 'circle-stroke-width': 4, 'circle-opacity': 0, 'circle-stroke-opacity': 0 } });
      // The rules' labels: dark text on a white halo (15:1 and more), as the square's name. (Play 3: "10 min"
      // fell on the base map's CENTRU): they take part in the label collision, placed first (this layer is above the
      // base map's), so a base map label under them gives way instead of overlapping; each may move to a side of its
      // point to find room.
      m.addLayer({ id: LABEL, type: 'symbol', source: SRC, filter: is('label'), layout: { 'text-field': ['get', 't'], 'text-size': 14, 'text-font': ['Noto Sans Regular'], 'text-variable-anchor': ['bottom', 'top', 'right', 'left'], 'text-radial-offset': 0.3, 'text-allow-overlap': false, 'text-ignore-placement': false, 'symbol-sort-key': 0 }, paint: { 'text-color': '#06141b', 'text-halo-color': '#ffffff', 'text-halo-width': 1.8, 'text-opacity': 0 } });
      m.addLayer({ id: FROM_LABEL, type: 'symbol', source: SRC, filter: is('from'), layout: { 'text-field': ['get', 'name'], 'text-size': 15, 'text-font': ['Noto Sans Regular'], 'text-offset': [0, 1.3], 'text-anchor': 'top', 'text-allow-overlap': true }, paint: { 'text-color': '#06141b', 'text-halo-color': '#ffffff', 'text-halo-width': 1.6, 'text-opacity': 0 } });
    }
    // No morph; as the walked zone comes in, the circle stays as a ghost by its style, not its strength
    // (at a third of it the line fell to 1.6:1): dashed and thinner, on its casing (3:1 and more on any ground), its
    // fill gone; the zone's own edge solid and wider: the two read apart without colour.
    const am = r.map, zoneA = d.zone.length ? am.walk : 0;
    const areaA = am.circleAlpha, fillA = am.circleAlpha * (1 - zoneA);
    m.setPaintProperty(AREA_LINE, 'line-dasharray', (zoneA > 0 ? [2, 2] : [1, 0]) as never);
    m.setPaintProperty(AREA_LINE, 'line-width', zoneA > 0 ? 1.8 : 2.5);
    m.setPaintProperty(AREA_CASE, 'line-width', zoneA > 0 ? 3.8 : 5);
    m.setPaintProperty(AREA, 'fill-opacity', 0.1 * fillA);
    m.setPaintProperty(AREA_CASE, 'line-opacity', 0.8 * areaA);
    m.setPaintProperty(AREA_LINE, 'line-opacity', areaA);
    m.setPaintProperty(ZONE, 'fill-opacity', 0.16 * zoneA);
    m.setPaintProperty(ZONE_LINE, 'line-opacity', zoneA);
    m.setPaintProperty(RING, 'fill-opacity', 0.04 * zoneA);
    m.setPaintProperty(RING_CASE, 'line-opacity', 0.45 * zoneA);
    m.setPaintProperty(RING_LINE, 'line-opacity', 0.85 * zoneA);
    m.setPaintProperty(ZONE_CASE, 'line-opacity', 0.8 * zoneA);
    m.setPaintProperty(LABEL, 'text-opacity', zoneA);
    const sA = am.schools;
    m.setPaintProperty(PTS, 'circle-opacity', ['match', ['get', 's'], 'out', 0, 'wait', 0.55 * sA, sA] as never);
    m.setPaintProperty(PTS, 'circle-stroke-opacity', ['match', ['get', 's'], 'out', 0.9 * sA, sA] as never);
    m.setPaintProperty(FROM, 'circle-opacity', am.origin);
    m.setPaintProperty(FROM, 'circle-stroke-opacity', am.origin);
    m.setPaintProperty(FROM_LABEL, 'text-opacity', am.origin);
    for (const id of LAYERS) m.setLayoutProperty(id, 'visibility', 'visible');
  }
}
