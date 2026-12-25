// The wind's particles (core/wind-flow-particles.ts, three/wind-flow-layer.ts) on a map: added while
// fx.windFlow.enabled is on, its series read from the place's prepared file (data/<place>/wind-flow-<window>.json,
// written by pipeline/sources/wind_flow_hours.py) or given in the look itself; removed otherwise. A missing or
// malformed file draws nothing (null over wrong). The emitters of the tint (the places a smell is assumed to come
// from) are read from the look: inline geometry, or the features of one of the place's sources. Wired with one line
// in map/three-layers/wire-later.ts.
import type { Map as MLMap } from 'maplibre-gl';
import type { Feature, FeatureCollection, Position } from 'geojson';
import { dataUrl } from '@orizont3d/data/data';
import { fxOf } from '../core/fx';
import { PROFILE } from '../core/profile';
import type { Place, Theme } from '../core/types';
import { newRequest } from './latest-request';
import { latest } from './three-layers/road-effects';
import { buildTintField, emitterNumbers, type LocalEmitter, type TintField } from '../core/wind-flow-tint';
import { nowStats } from './three-layers/season-wind';
import { nowWindOf } from '../core/season-wind';
import { daytimeHours, dominantOf, resolveLook, seriesHours, windFlowPath, type Dominant, type WindFlowFile, type WindFlowLook, type WindHour } from '../core/wind-flow';
import { windGridFlag, windGridSummary, type WindGridSummary } from '../core/wind-flow-grid';
import type { WindGrid } from '../core/wind-grid';

export const WIND_FLOW_LAYER = 'three:wind-flow';

/** What the layer on a map shows, for a legend or a still's caption: the window, its hours and its dominant sector. */
export interface WindFlowSummary { window: string; hours: number; dominant: Dominant | null; source?: string; license?: string; extracted?: string; /** The gridded set the particles follow, when one is on. */ grid?: WindGridSummary }

/** The look as it is drawn: the presets resolved, and the URL flag `?windgrid=<set>` laid over a wind that is on
 *  (core/wind-flow-grid.ts windGridFlag; without the flag nothing changes). */
const lookOf = (raw: WindFlowLook): WindFlowLook => {
  const look = resolveLook(raw), flag = look.enabled && typeof location !== 'undefined' ? windGridFlag(location.search) : null;
  return flag ? { ...look, ...flag } : look;
};
const gridOn = (look: WindFlowLook) => !!look.grid && look.mode !== 'still';

const layers = new WeakMap<MLMap, { key: string; tintKey: string; layer: import('../three/wind-flow-layer').WindFlowLayer; summary: WindFlowSummary }>();
const files = new Map<string, Promise<WindFlowFile | null>>();

/** A window's file, fetched once per page (a failed fetch is not kept, so a later step may try again). */
export function loadWindFlowFile(placeId: string, window: string): Promise<WindFlowFile | null> {
  const path = windFlowPath(placeId, window);
  let p = files.get(path);
  if (!p) {
    p = fetch(dataUrl(path)).then((r) => (r.ok ? (r.json() as Promise<WindFlowFile>) : null)).catch(() => null);
    files.set(path, p);
    void p.then((f) => { if (!f) files.delete(path); });
  }
  return p;
}

async function seriesFor(place: Place, look: WindFlowLook): Promise<{ hours: WindHour[]; file: WindFlowFile | null }> {
  // 'now' reads the forecast's own wind now from the manifest, so a rerun of the pipeline never leaves it stale;
  // missing = no hour (null over wrong), not a made-up wind
  if (look.series === 'now') { const w = nowWindOf(await nowStats(place.id));   // the models' median only (nowWindOf reads no legacy key)
    return { hours: w ? [{ kmh: w.kmh, from: (w.toDeg + 180) % 360 }] : [], file: null }; }
  if (look.series) return { hours: seriesHours(look.series), file: null };
  const file = await loadWindFlowFile(place.id, look.window);
  return { hours: daytimeHours(file, look.dayFrom, look.dayTo), file };
}

const sources = new Map<string, Promise<Feature[]>>();

/** The features of one of the place's GeoJSON sources, fetched once per page; none when it is missing. */
function sourceFeatures(place: Place, name: string): Promise<Feature[]> {
  const url = (place.sources as Record<string, { url?: string } | undefined>)[name]?.url;
  if (!url) return Promise.resolve([]);
  let p = sources.get(url);
  if (!p) {
    p = fetch(dataUrl(url)).then((r) => (r.ok ? (r.json() as Promise<FeatureCollection>) : null)).then((fc) => fc?.features ?? []).catch(() => []);
    sources.set(url, p);
    void p.then((f) => { if (!f.length) sources.delete(url); });
  }
  return p;
}

type ToLocal = (lng: number, lat: number) => [number, number];
const ring = (r: Position[], to: ToLocal) => r.map((c) => to(c[0], c[1]));

/** A feature's geometry into an emitter's lists, in local metres. */
function addGeometry(e: LocalEmitter, g: Feature['geometry'] | null, to: ToLocal) {
  if (!g) return;
  if (g.type === 'Point') e.points.push(to(g.coordinates[0], g.coordinates[1]));
  else if (g.type === 'MultiPoint') e.points.push(...ring(g.coordinates, to));
  else if (g.type === 'LineString') e.lines.push(ring(g.coordinates, to));
  else if (g.type === 'MultiLineString') for (const l of g.coordinates) e.lines.push(ring(l, to));
  else if (g.type === 'Polygon') e.polygons.push(g.coordinates.map((r) => ring(r, to)));
  else if (g.type === 'MultiPolygon') for (const poly of g.coordinates) e.polygons.push(poly.map((r) => ring(r, to)));
}

/** The look's emitters with their geometry in local metres: inline ones as they are, `source` ones from the place's
 *  data (every `where` pair equal; flowers only in their months when `month` is given; the profile's rule of the
 *  smell module: the commercial build without the level B observations, the public one without the illustrative
 *  features). An emitter without geometry (and not ambient) is left out. */
export async function localEmitters(place: Place, look: WindFlowLook, to: ToLocal): Promise<LocalEmitter[]> {
  const out: LocalEmitter[] = [];
  for (const raw of look.emitters ?? []) {
    if (!raw || typeof raw !== 'object') continue;
    const e: LocalEmitter = { ...emitterNumbers(raw, look.backdrop, look.carry, look.tintStrength), points: [], lines: [], polygons: [] };
    const pair = (c: unknown): c is [number, number] => Array.isArray(c) && typeof c[0] === 'number' && typeof c[1] === 'number';
    if (pair(raw.at)) e.points.push(to(raw.at[0], raw.at[1]));
    else if (Array.isArray(raw.at)) for (const c of raw.at) if (pair(c)) e.points.push(to(c[0], c[1]));
    if (Array.isArray(raw.line) && raw.line.length > 1) e.lines.push(raw.line.filter(pair).map((c) => to(c[0], c[1])));
    if (Array.isArray(raw.polygon) && raw.polygon.length > 2) e.polygons.push([raw.polygon.filter(pair).map((c) => to(c[0], c[1]))]);
    if (raw.source) {
      for (const f of await sourceFeatures(place, raw.source)) {
        const p = (f.properties ?? {}) as Record<string, unknown>;
        if (raw.where && !Object.entries(raw.where).every(([k, v]) => (p[k] ?? null) === v)) continue;
        if (raw.month != null && Array.isArray(p.months) && !p.months.includes(raw.month)) continue;
        if (PROFILE === 'commercial' ? p.tier === 'B' : p.profile === 'commercial') continue;
        addGeometry(e, f.geometry, to);
      }
    }
    if (e.ambient || e.points.length || e.lines.length || e.polygons.length) out.push(e);
  }
  return out;
}

const emittersKey = (look: WindFlowLook) => `${look.backdrop}|${look.carry}|${look.tintStrength}|${JSON.stringify(look.emitters ?? [])}`;

/** The series' identity: a change of it reloads the data and starts the replay again; anything else is only a look. */
const keyOf = (place: Place, look: WindFlowLook) => `${place.id}|${gridOn(look) ? `grid:${look.grid}` : look.series ? `series:${JSON.stringify(look.series)}` : look.mode === 'still' ? 'still' : look.window}|${look.dayFrom}-${look.dayTo}|${look.calmKmh}`;

const INK_FALLBACK = '';

export async function setWindFlow(m: MLMap, place: Place, theme: Theme, before?: string) {
  const latestCall = newRequest(m, 'wind-flow');
  const raw = fxOf(theme).windFlow as WindFlowLook;
  const has = layers.get(m);
  if (!raw.enabled) { if (has && m.getLayer(WIND_FLOW_LAYER)) m.removeLayer(WIND_FLOW_LAYER); layers.delete(m); return; }
  const look = lookOf(raw);
  // The neutral ink: the look's own color, else the theme's on a light backdrop (the data colors of a map are
  // exclusive), else the backdrop's tested one (core/wind-flow-tint.ts).
  const themeInk = look.backdrop === 'light' && theme.mode !== 'dark' && look.style !== 'manga' ? (theme.ui?.['text-primary'] ?? theme.palette?.ink ?? INK_FALLBACK) : INK_FALLBACK;
  const home = place.center as [number, number];
  for (const w of look.preload.split(',').map((s) => s.trim()).filter(Boolean)) void loadWindFlowFile(place.id, w);
  const key = keyOf(place, look), tintKey = emittersKey(look);
  if (has && has.key === key && has.tintKey === tintKey) { has.layer.setLook(look, home, themeInk); if (!m.getLayer(WIND_FLOW_LAYER)) m.addLayer(has.layer, before); return; }
  // A gridded set takes the place of the one point series: its particles follow the field, and a set that cannot be
  // read draws nothing.
  const [{ WindFlowLayer }, { localFrame }, { hours, file }, grid] = await Promise.all([import('../three/wind-flow-layer'), import('../three/layer-camera'), gridOn(look) || (look.mode === 'still' && !look.series) ? Promise.resolve({ hours: [] as WindHour[], file: null }) : seriesFor(place, look),
    gridOn(look) ? import('./wind-grid').then((x) => x.loadWindGrid(place.id, look.grid)) : Promise.resolve(null as WindGrid | null)]);
  if (!latestCall()) return;
  const tint: TintField | null = buildTintField(await localEmitters(place, look, localFrame({ lng: home[0], lat: home[1] })));
  if (!m.getStyle()) return;
  // The look may have changed while the files loaded: only the latest request draws (a newer call on this map,
  // or the map's current props, not this call's own theme compared with itself).
  const cur = latest(m), now = lookOf(fxOf(cur.theme ?? theme).windFlow as WindFlowLook);
  if (!latestCall() || !now.enabled || keyOf(cur.theme ? cur.place : place, now) !== key || emittersKey(now) !== tintKey) return;
  const dominant = dominantOf(hours, look.calmKmh);
  const summary: WindFlowSummary = grid ? { window: `grid:${look.grid}`, hours: grid.frames.length, dominant: null, source: grid.index.source, license: grid.index.license, extracted: grid.index.extracted, grid: windGridSummary(grid.index) }
    : { window: look.series ? 'series' : look.mode === 'still' ? 'still' : look.window, hours: hours.length, dominant, source: file?.source, license: file?.license, extracted: file?.extracted };
  const again = layers.get(m);
  if (again) {
    // New emitters over the same series keep the replay where it is; a new series starts it again.
    again.layer.setLook(look, home, themeInk, { hours, dominant, tint, grid }, again.key !== key);
    if (!m.getLayer(WIND_FLOW_LAYER)) m.addLayer(again.layer, before);
    layers.set(m, { key, tintKey, layer: again.layer, summary });
    return;
  }
  const layer = new WindFlowLayer(home, { hours, dominant, tint, grid }, look, themeInk, WIND_FLOW_LAYER);
  m.addLayer(layer, before);
  layers.set(m, { key, tintKey, layer, summary });
}

/** The series the map's particles replay (null without a layer): for the legend and the dominant mode's caption. */
export const windFlowSummaryOn = (m: MLMap): WindFlowSummary | null => layers.get(m)?.summary ?? null;
