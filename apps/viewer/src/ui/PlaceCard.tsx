// The place card for a stranger, in Romanian or English: click the map (or use the centre, or pick a search result)
// and the card says what is here, how to get here, what is within a 10-minute walk, the weather, the air and the
// noise now, and the practical things (the emergency number, the local time, the sunset). Every row names its source
// and its data tier; "no data" where the data does not say. The card is also the text alternative of the place: a
// dialog with headed sections, Escape closes it. The Wikipedia text is shown as Wikipedia gives it.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { FeatureCollection, LineString, MultiLineString, MultiPolygon, Point, Polygon } from 'geojson';
import type { Map as MLMap, MapMouseEvent } from 'maplibre-gl';
import type { Lang, Place } from '../core/types';
import type { Manifest } from '@orizont3d/data/manifest';
import { cellNear, dist, emergencyNumber, linesNear, nearestSensor, nearestStops, noiseNear, toCentre, type Pt } from '../core/place-card';
import { inPolygon } from '../core/area-stats';
import { weatherCard, weatherLines } from '../core/weather-card';
import { extractedLocalOf, localIso, clockLabel } from '../core/time';
import { sunTicks } from '../core/sun';
import { putGeoJson } from '../map/geojson-source';
import { featuresAround, placeFile, wikiAround, type Wiki } from './place-card-data';
import { pictureTier } from '../core/wiki';
import { loadWeatherSnapshot } from './use-weather';
import { useDialog } from './use-dialog';
import { CloseButton } from './CloseButton';
import { NoData } from './NoData';

import { text } from '../i18n';
type Tier = 'A' | 'B' | 'C' | 'D';
interface RowT { label: string; value: ReactNode | null; source: string; tier: Tier; href?: string }
interface Props { map: MLMap; place: Place; lang: Lang; t?: string; manifest: Manifest | null; at: Pt | null; onPick: (p: Pt) => void; onClose: () => void; color: string }

const T = {
  ro: { title: 'Fișa locului', hint: 'Dă clic pe hartă, folosește centrul hărții sau alege un loc din căutare.', centre: 'Din centrul hărții', close: 'Închide', none: 'fără date', loading: 'se încarcă...',
    s1: 'Ce e aici', s2: 'Cum ajungi', s3: 'La 10 minute pe jos', s4: 'Acum', s5: 'Practic',
    name: 'Loc', area: 'Cartier', about: 'Pe scurt', since: 'Din anul', photo: 'Fotografie', wikiOther: '(articol în engleză)',
    stops: 'Stații apropiate', lines: 'Linii la 300 m', toCentre: 'Până la centru', centreV: (km: number, m: number) => `${km.toLocaleString('ro-RO')} km în linie dreaptă, cel puțin ${m} min pe jos`,
    health: 'Medic (spital, clinică, cabinet)', pharmacy: 'Farmacie', atm: 'Bancomat', shop: 'Magazin alimentar', park: 'Parc',
    walk: (m: number) => (m <= 10 ? `da, ${m} min` : `nu, ${m} min`), over: 'nu, peste 30 min', noCell: 'Nu sunt date aici: nu locuiește nimeni, iar modelul de mers nu are celula.',
    weather: 'Vreme', air: 'Aer (PM2.5)', airV: (v: number, m: number, name: string | null) => `${v} µg/m³, senzorul ${name ?? ''} la ${m} m`, noise: 'Zgomotul străzii', noiseV: (db: number) => `~${db} dB (modelat după clasa străzii)`,
    sos: 'Urgențe', time: 'Ora locală', sunset: 'Apus', min: 'min', m: 'm',
    privacy: 'Pentru Wikipedia, Wikidata și Commons, browserul tău trimite coordonatele punctului către Wikimedia; restul vine din datele hărții.',
    modes: { bus: 'autobuz', trolleybus: 'troleibuz', tram: 'tramvai', subway: 'metrou', train: 'tren', light_rail: 'tren ușor', ferry: 'feribot' } as Record<string, string>,
    offline: 'Nu sunt date aici: Wikipedia nu a răspuns.', computed: 'calculat (suncalc)', law: 'numărul unic de urgență' },
  en: { title: 'Place card', hint: 'Click the map, use the map\'s center or pick a place from the search.', centre: 'From the map\'s center', close: 'Close', none: 'no data', loading: 'loading...',
    s1: 'What is here', s2: 'Getting here', s3: 'Within a 10-minute walk', s4: 'Now', s5: 'Practical',
    name: 'The place', area: 'Neighborhood', about: 'In short', since: 'Since', photo: 'Photo', wikiOther: '(article in Romanian)',
    stops: 'Nearby stops', lines: 'Lines within 300 m', toCentre: 'To the center', centreV: (km: number, m: number) => `${km.toLocaleString('en-US')} km in a straight line, at least ${m} min on foot`,
    health: 'Doctor (hospital, clinic, practice)', pharmacy: 'Pharmacy', atm: 'Cash machine', shop: 'Food shop', park: 'Park',
    walk: (m: number) => (m <= 10 ? `yes, ${m} min` : `no, ${m} min`), over: 'no, over 30 min', noCell: 'No data here: nobody lives here, and the walking model has no cell.',
    weather: 'Weather', air: 'Air (PM2.5)', airV: (v: number, m: number, name: string | null) => `${v} µg/m³, sensor ${name ?? ''} ${m} m away`, noise: 'Street noise', noiseV: (db: number) => `~${db} dB (modeled from the street class)`,
    sos: 'Emergency', time: 'Local time', sunset: 'Sunset', min: 'min', m: 'm',
    privacy: 'For Wikipedia, Wikidata and Commons your browser sends the point\'s coordinates to Wikimedia; the rest comes from the map\'s data.',
    modes: { bus: 'bus', trolleybus: 'trolleybus', tram: 'tram', subway: 'subway', train: 'train', light_rail: 'light rail', ferry: 'ferry' } as Record<string, string>,
    offline: 'No data here: Wikipedia did not answer.', computed: 'computed (suncalc)', law: 'the single emergency number' },
};

const SRC = 'place-card', DOT = 'fx:place-card';
const lines = (g: LineString | MultiLineString): Pt[][] => (g.type === 'LineString' ? [g.coordinates as Pt[]] : (g.coordinates as Pt[][]));
const licenceTier = pictureTier;

interface Local {
  landmark: string | null; area: string | null;
  stops: ReturnType<typeof nearestStops>; lines: ReturnType<typeof linesNear>; noise: number | null;
  air: ReturnType<typeof nearestSensor>; cell: Record<string, number | null> | null; hasCells: boolean;
  weather: ReturnType<typeof weatherCard>;
}

async function readLocal(place: Place, p: Pt, t: string, manifest: Manifest | null): Promise<Local> {
  const s = place.sources;
  const [marks, units, cells, air, stopF, lineF, noiseF, snap] = await Promise.all([
    s.landmarks ? placeFile(s.landmarks.url) : null,
    s.subunits ? placeFile(s.subunits.url) : null,
    s.services ? placeFile(s.services.url.replace(/services\.geojson$/, 'services-cells.json')) : null,
    s.air ? placeFile(s.air.url) : null,
    s.transit?.kind === 'pmtiles' ? featuresAround(s.transit.url, 'stops', p, 500) : [],
    s.transit?.kind === 'pmtiles' ? featuresAround(s.transit.url, 'lines', p, 300) : [],
    s.noise?.kind === 'pmtiles' ? featuresAround(s.noise.url, 'noise', p, 80) : [],
    loadWeatherSnapshot(place.id),
  ]);
  const near = ((marks as FeatureCollection | null)?.features ?? [])
    .map((f) => ({ name: f.properties?.name as string | undefined, d: f.geometry.type === 'Point' ? dist(p, (f.geometry as Point).coordinates as Pt) : Infinity }))
    .filter((x) => x.name && x.d <= 150).sort((a, b) => a.d - b.d)[0];
  const unit = ((units as FeatureCollection | null)?.features ?? []).find((f) => (f.geometry.type === 'Polygon' || f.geometry.type === 'MultiPolygon') && inPolygon(p[0], p[1], f.geometry as Polygon | MultiPolygon));
  const c = cells as { lon: number[]; lat: number[] } & Record<string, (number | null)[]> | null;
  const i = c ? cellNear(c, p) : null;
  const sensors = ((air as FeatureCollection | null)?.features ?? []).filter((f) => f.geometry.type === 'Point')
    .map((f) => ({ name: (f.properties?.name as string) ?? null, pm25: typeof f.properties?.pm25 === 'number' ? f.properties.pm25 as number : null, time: (f.properties?.time as string) ?? null, at: (f.geometry as Point).coordinates as Pt }));
  return {
    landmark: near?.name ?? null,
    area: (unit?.properties?.name as string) ?? null,
    stops: nearestStops(p, stopF.filter((f) => f.geometry.type === 'Point').map((f) => ({ name: (f.properties?.name as string) ?? null, modes: String(f.properties?.modes ?? ''), at: (f.geometry as Point).coordinates as Pt }))),
    lines: linesNear(p, lineF.filter((f) => f.geometry.type === 'LineString' || f.geometry.type === 'MultiLineString').map((f) => ({ ref: (f.properties?.ref as string) ?? null, mode: String(f.properties?.mode ?? ''), coords: lines(f.geometry as LineString) }))),
    noise: noiseNear(p, noiseF.filter((f) => f.geometry.type === 'LineString' || f.geometry.type === 'MultiLineString').map((f) => ({ db: typeof f.properties?.db === 'number' ? f.properties.db as number : null, coords: lines(f.geometry as LineString) }))),
    air: nearestSensor(p, sensors),
    cell: c && i !== null ? Object.fromEntries(['health', 'pharmacy', 'atm', 'shop', 'park'].map((k) => [k, c[k]?.[i] ?? null])) : null,
    hasCells: !!c,
    weather: weatherCard(snap, t, extractedLocalOf(manifest?.clouds?.extracted, place.timezone)),
  };
}

function Row({ r, lang }: { r: RowT; lang: Lang }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(7em, 34%) 1fr', columnGap: 10, padding: '3px 0', borderTop: '1px solid var(--border-default, #15323d)' }}>
      <dt className="muted">{r.label}</dt>
      <dd style={{ margin: 0 }}>{r.value ?? <NoData lang={lang} />}</dd>
      <dd className="mono small muted" style={{ margin: 0, gridColumn: 2, fontSize: 12 }}>{r.href ? <a href={r.href} target="_blank" rel="noreferrer">{r.source}</a> : r.source} · <span className={`badge tier-${r.tier}`} title={`tier ${r.tier}`}>{r.tier}</span></dd>
    </div>
  );
}

export function PlaceCard({ map, place, lang, t, manifest, at, onPick, onClose, color }: Props) {
  const tx = T[lang];
  const close = useRef<HTMLButtonElement>(null);
  useDialog(close, onClose);
  const now = t ?? localIso(new Date(), place.timezone);
  const [local, setLocal] = useState<{ key: string; v: Local } | null>(null);
  const [wiki, setWiki] = useState<{ key: string; v: Wiki } | null>(null);
  const key = at ? `${at[0].toFixed(5)},${at[1].toFixed(5)}|${lang}` : '';

  useEffect(() => {
    const click = (e: MapMouseEvent) => onPick([e.lngLat.lng, e.lngLat.lat]);
    map.on('click', click);
    return () => { map.off('click', click); };
  }, [map, onPick]);

  useEffect(() => {
    putGeoJson(map, SRC, { type: 'FeatureCollection', features: at ? [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: at } }] : [] });
    if (!map.getLayer(DOT)) map.addLayer({ id: DOT, type: 'circle', source: SRC, paint: { 'circle-radius': 7, 'circle-color': color, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 } });
  }, [map, at, color]);
  useEffect(() => () => { if (map.getLayer(DOT)) map.removeLayer(DOT); if (map.getSource(SRC)) map.removeSource(SRC); }, [map]);

  // Two independent loads: the map's own data first, Wikipedia after (slower, maybe offline); neither blocks the map.
  useEffect(() => {
    if (!at) return;
    let alive = true;
    void readLocal(place, at, now, manifest).then((v) => { if (alive) setLocal({ key, v }); });
    void wikiAround(at, lang).then((v) => { if (alive) setWiki({ key, v }); });
    return () => { alive = false; };
    // `now` matters by its hour only (the weather); the key carries the point and the language.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, place, manifest, now.slice(0, 13)]);

  const L = local?.key === key ? local.v : null;
  const W = wiki?.key === key ? wiki.v : null;
  const credit = (k: string | undefined): { source: string; tier: Tier } => {
    const c = k ? place.credits[k] : undefined;
    return { source: c?.text.split(/[,(]/)[0].trim() ?? (k ?? '-'), tier: (c?.tier ?? 'D') as Tier };
  };
  const osm = credit('osm');
  const loading = <span className="muted">{tx.loading}</span>;
  const val = <V,>(ready: boolean, v: V | null, show: (v: V) => ReactNode): ReactNode | null => (!ready ? loading : v === null || v === undefined ? null : show(v));

  const sun = useMemo(() => sunTicks(place, now).find((x) => x.id === 'sunset')?.label ?? null, [place, now]);
  const walkRow = (k: 'health' | 'pharmacy' | 'atm' | 'shop' | 'park'): RowT => {
    const v = L ? (!L.hasCells ? null : L.cell === null ? tx.noCell : L.cell[k] === null ? tx.over : tx.walk(Math.round(L.cell[k]!))) : loading;
    // The worse of the two tiers: OSM places and the modelled residents' cells.
    return { label: tx[k], value: v, source: `OSM + ${credit('ghsl-pop').source}`, tier: [osm.tier, credit('ghsl-pop').tier].sort().pop() as Tier };
  };
  const wikiTier: Tier = 'A';
  const sections: { id: string; title: string; rows: RowT[]; extra?: ReactNode }[] = !at ? [] : [
    { id: 's1', title: tx.s1, rows: [
      { label: tx.name, value: val(!!L, L?.landmark ?? (W?.summary?.title ?? null), (v) => v), ...osm },
      { label: tx.area, value: val(!!L, L?.area ?? null, (v) => v), ...credit(place.sources.subunits?.credit) },
      { label: tx.about, value: !W ? loading : W.status === 'failed' ? tx.offline : W.summary ? <>{W.summary.extract}{W.other ? <span className="muted"> {tx.wikiOther}</span> : null}</> : null,
        source: W?.summary ? `Wikipedia (${W.summary.lang}), CC BY-SA 4.0` : 'Wikipedia', tier: wikiTier, href: W?.summary?.url || undefined },
      { label: tx.since, value: !W ? loading : W.item?.inception ? String(W.item.inception) : (W.item?.description ?? null), source: W?.summary?.qid ? `Wikidata ${W.summary.qid}, CC0` : 'Wikidata, CC0', tier: 'A', href: W?.summary?.qid ? `https://www.wikidata.org/wiki/${W.summary.qid}` : undefined },
    ], extra: W?.picture ? (
      <figure style={{ margin: '6px 0 0' }}>
        <img src={W.picture.thumb} alt={W.summary?.title ?? ''} loading="lazy" style={{ width: '100%', height: 'auto', maxHeight: 220, objectFit: 'cover', borderRadius: 4 }} />
        <figcaption className="small muted">{tx.photo}: {W.picture.author ?? '?'}, {W.picture.licence ?? '?'} · <a href={W.picture.page} target="_blank" rel="noreferrer">Wikimedia Commons</a> <span className={`badge tier-${licenceTier(W.picture.licence)}`}>{licenceTier(W.picture.licence)}</span></figcaption>
      </figure>
    ) : null },
    { id: 's2', title: tx.s2, rows: [
      { label: tx.stops, value: val(!!L, L && L.stops.length ? L.stops : null, (v) => v.map((s) => `${s.name ?? '-'} (${s.m} ${tx.m}, ${s.min} ${tx.min})`).join('; ')), ...credit(place.sources.transit?.credit) },
      { label: tx.lines, value: val(!!L, L && L.lines.length ? L.lines : null, (v) => v.map((g) => `${tx.modes[g.mode] ?? g.mode} ${g.refs.join(', ')}`).join('; ')), ...credit(place.sources.transit?.credit) },
      { label: tx.toCentre, value: (() => { const c = toCentre(at, place.center as Pt); return tx.centreV(c.km, c.minAtLeast); })(), source: text(lang, 'map.computedFromThePlaceCenter'), tier: 'A' },
    ] },
    { id: 's3', title: tx.s3, rows: (['health', 'pharmacy', 'atm', 'shop', 'park'] as const).map(walkRow) },
    { id: 's4', title: tx.s4, rows: [
      { label: tx.weather, value: val(!!L, L?.weather ?? null, (w) => { const l = weatherLines(w, lang, extractedLocalOf(manifest?.clouds?.extracted, place.timezone)); return `${l.main}, ${l.sky.toLowerCase()} (${l.when})`; }), ...credit('open-meteo') },
      { label: tx.air, value: val(!!L, L?.air ?? null, (a) => tx.airV(a.pm25!, a.m, a.name)), ...credit(place.sources.air?.credit) },
      { label: tx.noise, value: val(!!L, L?.noise ?? null, (n) => tx.noiseV(n)), ...credit(place.sources.noise?.credit) },
    ] },
    { id: 's5', title: tx.s5, rows: [
      { label: tx.sos, value: emergencyNumber((place as { country?: string }).country), source: tx.law, tier: 'A' },
      { label: tx.time, value: clockLabel(t, place.timezone), source: place.timezone, tier: 'A' },
      { label: tx.sunset, value: sun, source: tx.computed, tier: 'A' },
    ] },
  ];
  const heading = L?.landmark ?? W?.summary?.title ?? (at ? `${at[1].toFixed(5)}, ${at[0].toFixed(5)}` : '');

  return (
    <section className="panel ride-panel profile-tool place-card" role="dialog" aria-label={tx.title} style={{ maxHeight: 'min(78vh, 760px)', overflowY: 'auto' }}>
      <header className="ride-head"><strong aria-live="polite">{tx.title}{heading ? `: ${heading}` : ''}</strong><CloseButton ref={close} label={tx.close} onClose={onClose} className="icon-button" /></header>
      <p className="small">{tx.hint}</p>
      <div className="row" style={{ gap: 8 }}><button type="button" className="chip" onClick={() => { const c = map.getCenter(); onPick([c.lng, c.lat]); }}>{tx.centre}</button></div>
      {sections.map((s) => (
        <section key={s.id} aria-labelledby={`pc-${s.id}`}>
          <h3 id={`pc-${s.id}`} className="eyebrow">{s.title}</h3>
          <dl className="small" style={{ margin: '2px 0 8px' }}>{s.rows.map((r) => <Row key={r.label} r={r} lang={lang} />)}</dl>
          {s.extra}
        </section>
      ))}
      {at && <p className="small muted">{tx.privacy}</p>}
    </section>
  );
}
