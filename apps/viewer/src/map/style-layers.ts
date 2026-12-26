// The MapLibre side of the map's look (moved out of MapView): the export's fades, the sources and layers of the
// modules and effects, the epoch cut, the raster opacity and the light of the hour.
import { deferSky } from './fly-out-look';
import { liftWindows } from './lift-windows';
import { applyValley, reapplyValley, valleyNow } from './valley';
import { fxOff, terrainFlatProbe, terrainZOverride } from './fx-off';
import { reliefByDefault, setFullTerrain } from '../core/terrain-scale';
import { terrainBase } from '../core/default-relief';
import { ensureTerrain } from './ensure-terrain';
import { openOpacity, openSlot } from '../core/opening';
import type { FeatureCollection } from 'geojson';
import type { Map as MLMap, ExpressionSpecification, GeoJSONSource } from 'maplibre-gl';
import { newWindow } from '../core/epoch-new';
import { dataUrl as sourceUrl, sourceShown } from '@orizont3d/data/data';
import type { Outline } from '../core/boundary';
import type { OdModule } from '../core/module';
import type { Place, Theme } from '../core/types';
import { placeSeconds, wallClock } from '../core/time';
import { fxOf } from '../core/fx';
import { dayShare, windowShare } from '../core/light';
import { sunLocal } from '../core/ink';
import { streetSurfaceOf } from './street-surface';
import { renewalOf } from './renewal';
import { attributionOf } from '../core/attribution';
import { clipTiles, registerClip } from './coverage-tiles';
import { crossfadeOpacity } from '../core/coverage-tiles';
import { applyLight, applySky, mix, skyFor, sunAt, warm } from './atmosphere';
import { qualityLevel } from './quality';
import { sunwardFor } from './aerial-sun';
import { applyRealismLight } from './realism-light';
import { addCarriageways, firstLabel, firstRoad, spaceStreetNames, styleWaterNames, addStreetHalo, placeStreetSpill, setStreetHalo, setWetStreets } from './streets';
import { addHillshade, addNightGround, setHypso, setValleyFog, setHillshadeSun } from './terrain-look';
import { addSuburbBoxes, setBoundaryLine, setBoundaryMask, setInnerGlow, setSubunitLabels } from './place-labels';
import { setStoryFx } from './story-marks';
import { onHomeScreen } from './home-screen';
import { secondsOfDay } from '../core/trails-look';
import { trailsOf } from './json-stores';
import { litShare } from '../three/walls';
import { trafficShare } from '../three/roads';
import { trafficLayerOf } from './three-layers/traffic';
import { lampsOf, sunDiscTick, carsOf, leavesOf, petalsOf, realWeatherFlags, setHeightFog, cloudLookAt, cloudsOf, cloudTint, fogOf, reflectionsOf, hypsoLast, hypsoRange, latest, nightLights, facadesOf, flagsOf, smokeOf, volumesOf, volumeOf, conesOf, maquettesOf, precipLater, wind10Now, pulsesOf, clockSeconds, roofsOf, snowAt, sunArcAt, weatherNow, windowsOf } from './three-layers';
import { certaintyOf, edgeSmoke, OPACITY_PROPS, scaled } from '../core/uncertainty';
import { setWaterlines } from './waterlines';
import { applyDawn, dawnLights } from './sunrise-front';
import { setKerbs } from './kerbs';
import { setTunnelsOnTerrain } from './tunnels-terrain';
import { DRAPE_FLAG } from '../core/drape-flag';
import { setCityTrees } from './city-trees';
import { ARCGIS_READERS } from '../core/arcgis';
import { mixHex, silhouetteK, SILHOUETTE_INK } from '../core/silhouette';
import { arcgisSource, readLive } from '../core/live-source';
import { setBlueHour } from './blue-hour';
import { treeColourExpression } from '../core/tree-season';
import { sourceLook } from '../core/layer-cascade/global-sources';

/** The map's own fades run on the wall clock: labels fade in over 300 ms and raster tiles over their fade duration, so a
 *  frame grabbed at a given clip time could hold a half-faded label (N7). During an export both are 0; the returned
 *  function puts them back. `_fadeDuration` has no public setter (MapLibre 6.13 reads it in `_render`). */
// A private field: feature-detected, so a MapLibre that renames it only loses the frozen label fade (warned once), it
// never gets a stray property.
let fadeWarned = false;
function hasFade(m: MLMap): m is MLMap & { _fadeDuration: number } {
  const ok = typeof (m as unknown as { _fadeDuration?: unknown })._fadeDuration === 'number';
  if (!ok && !fadeWarned) { fadeWarned = true; console.warn('MapLibre no longer has _fadeDuration: label fades are not frozen in exports'); }
  return ok;
}
export function zeroFades(m: MLMap) {
  if (hasFade(m)) m._fadeDuration = 0;
  for (const l of m.getStyle().layers) if (l.type === 'raster' && m.getPaintProperty(l.id, 'raster-fade-duration') !== 0) m.setPaintProperty(l.id, 'raster-fade-duration', 0);
}
export function freezeFades(m: MLMap): () => void {
  const fade = hasFade(m);
  const symbolFade = fade ? m._fadeDuration : 0;
  if (fade) m._fadeDuration = 0;
  const rasters = m.getStyle().layers.filter((l) => l.type === 'raster').map((l) => [l.id, m.getPaintProperty(l.id, 'raster-fade-duration')] as const);
  for (const [id] of rasters) m.setPaintProperty(id, 'raster-fade-duration', 0);
  return () => {
    if (fade) m._fadeDuration = symbolFade;
    for (const [id, v] of rasters) if (m.getLayer(id)) m.setPaintProperty(id, 'raster-fade-duration', v ?? undefined);
  };
}

/** The relief's source at a coarser DEM (`maxzoom` > 0, under the source's own): a second raster-dem source of
 *  the same tiles, `<place>/terrain-z<maxzoom>`, added once; else the place's own. */
export function terrainSourceOf(m: MLMap, place: Place, maxzoom: number): string {
  const own = `${place.id}/terrain`, src = place.sources.terrain;
  if (!src || src.kind !== 'raster-dem') return own;
  // The 3D terrain on a source of its own, the same tiles (MapLibre's advice: a hillshade and the terrain never
  // share one)
  const key = !maxzoom || maxzoom >= (src.maxzoom ?? 15) ? `${own}-3d` : `${own}-z${maxzoom}`;
  if (key === `${own}-3d` && !m.getSource(key)) { m.addSource(key, { type: 'raster-dem', tiles: [src.url], encoding: 'terrarium', tileSize: src.tileSize ?? 256, maxzoom: src.maxzoom ?? 15, attribution: attributionOf(place, 'terrain') }); return key; }
  if (!m.getSource(key)) m.addSource(key, { type: 'raster-dem', tiles: [src.url], encoding: 'terrarium', tileSize: src.tileSize ?? 256, maxzoom, attribution: attributionOf(place, 'terrain') });
  return key;
}

/** The terrain's base exaggeration on this map (core/default-relief.ts terrainBase): the first active module's own when
 *  the place's terrain source is on the map, else the default relief where the place has elevation tiles and the map
 *  takes it (core/terrain-scale.ts reliefByDefault), else null (flat). */
export function terrainBaseOf(m: MLMap, place: Place, modules: readonly OdModule[]): number | null {
  return terrainBase(place, modules, { moduleSource: !!m.getSource(`${place.id}/terrain`), byDefault: reliefByDefault(m) });
}

/** The 3D terrain the map asks for, before a valley's rise scales it: the base exaggeration times the theme's
 *  fx.terrain.exaggeration, on the terrain's own source (terrainSourceOf, added with its credit for the footer); null =
 *  flat. The light 2D mode takes it away and gives it back with the 3D (map/lite-map.ts). */
export function terrainWanted(m: MLMap, place: Place, theme: Theme, modules: readonly OdModule[]): { source: string; exaggeration: number } | null {
  const base = terrainBaseOf(m, place, modules);
  return base ? { source: terrainSourceOf(m, place, terrainZOverride() || fxOf(theme).terrain.maxzoom), exaggeration: base * fxOf(theme).terrain.exaggeration } : null;
}

export function addSource(m: MLMap, place: Place, id: string) {
  const src = place.sources[id];
  const key = `${place.id}/${id}`;
  if (m.getSource(key) || !sourceShown(src)) return;
  const attribution = attributionOf(place, id);
  if (src.kind === 'pmtiles') m.addSource(key, { type: 'vector', url: `pmtiles://${sourceUrl(src.url)}`, attribution });
  else if (src.kind === 'geojson') m.addSource(key, { type: 'geojson', data: sourceUrl(src.url), attribution });
  else if (src.kind === 'raster-dem') m.addSource(key, { type: 'raster-dem', tiles: [src.url], encoding: 'terrarium', tileSize: src.tileSize ?? 256, maxzoom: src.maxzoom ?? 15, attribution });
  // A planet layer served as raster tiles by z / x / y (registry kind `raster-xyz`, a WMTS in the web mercator grid),
  // as core/layer-cascade/global-sources.ts planetSources makes it.
  else if (src.kind === 'raster') m.addSource(key, { type: 'raster', tiles: [src.url], tileSize: src.tileSize ?? 256, maxzoom: src.maxzoom ?? 19, attribution });
  else if (src.kind === 'pmtiles-raster') m.addSource(key, { type: 'raster', url: `pmtiles://${sourceUrl(src.url)}`, tileSize: 256, attribution });
  // One georeferenced picture (the relief's light without direction, pipeline/sources/relief_shade.py).
  else if (src.kind === 'image' && src.coordinates) m.addSource(key, { type: 'image', url: sourceUrl(src.url), coordinates: src.coordinates });
  // An XYZ or WMS raster clipped to its coverage polygon (map/coverage-tiles.ts): the tiles outside never asked.
  else if (src.kind === 'raster-clip') {
    registerClip(key, { url: src.url, wms: src.wms, size: src.tileSize ?? 256, coverage: src.coverage ? sourceUrl(src.coverage) : undefined, keyWhite: src.keyWhite });
    m.addSource(key, { type: 'raster', tiles: [clipTiles(key)], tileSize: src.tileSize ?? 256, minzoom: src.minzoom ?? 0, maxzoom: src.maxzoom ?? 19, attribution });
  }
  // A JSON of the module's own kind: an empty GeoJSON source now, filled by the module's loader (M4).
  else if (src.kind === 'json') m.addSource(key, { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, attribution });
  // A layer published in ArcGIS, read live for the place's box (core/arcgis.ts): empty until it answers, empty if it
  // fails (the live status says so).
  else if (src.kind === 'arcgis') {
    m.addSource(key, { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, attribution });
    const reader = ARCGIS_READERS[id];
    const c = src.credit ? place.credits[src.credit] : undefined;
    const source = arcgisSource({ url: src.url, tier: c?.tier ?? 'D', outFields: reader?.outFields, shape: reader?.shape,
      credit: { text: c?.text ?? src.url, licence: c?.license ?? '', url: c?.url ?? src.url, attribution: attribution ?? c?.text ?? src.url } });
    readLive(source, { bbox: place.bbox }, null).then((snap) => {
      if (snap) (m.getSource(key) as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: snap.items });
    });
  }
}

/** Where a module's layer goes. The hillshade and the
 *  area fills marked `od:under-roads` (the growth's cells) under the basemap's first road, so the streets stay the
 *  same when a step brings them in; every other layer under the labels, as before. */
export function layerBefore(layer: { type: string; metadata?: unknown }, labels: string | undefined, roads: string | undefined): string | undefined {
  const under = layer.type === 'hillshade' || !!(layer.metadata as Record<string, unknown> | undefined)?.['od:under-roads'];
  return under ? roads ?? labels : labels;
}

/** The raster layer's opacity as a cross-fade from `minzoom` (0) to `minzoom + 1` (its own opacity when a number). */
export function fadeInRaster(spec: { minzoom?: number; paint?: Record<string, unknown> }, minzoom: number) {
  const own = spec.paint?.['raster-opacity'];
  spec.paint = { ...(spec.paint ?? {}), 'raster-opacity': crossfadeOpacity(minzoom, typeof own === 'number' ? own : 1) };
  spec.minzoom = Math.max(spec.minzoom ?? 0, minzoom);
}

type ModuleLayer = ReturnType<OdModule['layers']>[number];

const RASTER_SOURCES = new Set(['pmtiles-raster', 'raster', 'raster-clip', 'raster-dem', 'image']);
const VECTOR_SOURCES = new Set(['pmtiles', 'geojson', 'json', 'arcgis']);
/** A module may carry both a vector and a raster layer for one source (the growth: polygons for a place's own cut, the
 *  epoch raster for the planet tier). Only the layers that fit the source the place has are drawn: a raster layer never
 *  on a vector source, a vector layer (fill, line, ...) never on a raster one. A layer with no source or an unknown one
 *  is kept. */
export function layerFitsSource(layer: ModuleLayer, src: { kind: string } | undefined): boolean {
  if (!src || !('source' in layer) || typeof layer.source !== 'string') return true;
  if (layer.type === 'raster') return !VECTOR_SOURCES.has(src.kind);
  if (layer.type === 'hillshade') return true;
  return !RASTER_SOURCES.has(src.kind);
}
const drawnLayers = (place: Place, mod: OdModule, theme: Theme, variant?: string) =>
  mod.layers(theme, variant).filter((l) => layerFitsSource(l, 'source' in l && typeof l.source === 'string' ? place.sources[l.source] : undefined));

/** A module's layer as the map gets it: on the place's source, `od:` id, cut at the epoch shown, a clipped raster faded in. */
function moduleLayerSpec(place: Place, mod: OdModule, layer: ModuleLayer, epoch?: number): ModuleLayer {
  const source = 'source' in layer && typeof layer.source === 'string' ? `${place.id}/${layer.source}` : undefined;
  const spec = { ...layer, ...(source ? { source } : {}), id: `od:${layer.id}` } as ModuleLayer;
  // Epochs: cut the layer at the year shown; objects without the field stay (nothing unknown disappears).
  if (mod.epochs && epoch !== undefined && 'filter' in spec) {
    const cut: ExpressionSpecification = ['any', ['!', ['has', mod.epochs.field]], ['<=', ['get', mod.epochs.field], epoch]];
    (spec as { filter?: ExpressionSpecification }).filter = spec.filter ? ['all', spec.filter as ExpressionSpecification, cut] : cut;
  } else if (mod.epochs && epoch !== undefined) {
    (spec as { filter?: ExpressionSpecification }).filter = ['any', ['!', ['has', mod.epochs.field]], ['<=', ['get', mod.epochs.field], epoch]];
  }
  // A raster on a `raster-clip` source with `fadeIn` comes in over one zoom level from the source's minzoom.
  const clipSrc = 'source' in layer && typeof layer.source === 'string' ? place.sources[layer.source] : undefined;
  if (spec.type === 'raster' && clipSrc?.kind === 'raster-clip' && clipSrc.fadeIn) fadeInRaster(spec as { minzoom?: number; paint?: Record<string, unknown> }, clipSrc.minzoom ?? 0);
  return spec;
}

/** The `od:` layers on a map, each with its module and the spec it was last given (by addModules, restyleModules or
 *  reconcileModules); a style's load (addModules) starts it again. */
interface OwnedLayer { mod: string; spec: ModuleLayer; hidden: boolean }
const ownedOf = new WeakMap<MLMap, Map<string, OwnedLayer>>();
/** Is this `od:` layer held hidden by the module plan (a module that left, reconcileModules)? Then no other code shows
 *  it again (the reveal's end, the clip's declutter). Always false when no reconcile ran (`?rebuild=legacy`). */
export function moduleLayerHidden(m: MLMap, id: string): boolean {
  return ownedOf.get(m)?.get(id)?.hidden === true;
}
const shapeKey = (l: ModuleLayer) => JSON.stringify([l.type, 'source' in l ? l.source ?? null : null, (l as { 'source-layer'?: unknown })['source-layer'] ?? null]);
type Props = Record<string, unknown>;
/** Sets on a kept layer the values of `to` that differ from `from` (a value `to` drops goes back to the default). */
function setSpec(m: MLMap, id: string, from: ModuleLayer | null, to: ModuleLayer) {
  const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);
  const setPaint = m.setPaintProperty.bind(m) as (id: string, k: string, v: unknown) => void;
  const setLayout = m.setLayoutProperty.bind(m) as (id: string, k: string, v: unknown) => void;
  const pa = ((from as { paint?: Props } | null)?.paint) ?? {}, pb = (to as { paint?: Props }).paint ?? {};
  for (const k of new Set([...Object.keys(pa), ...Object.keys(pb)])) if (!from || !same(pa[k], pb[k])) setPaint(id, k, pb[k]);
  const la = ((from as { layout?: Props } | null)?.layout) ?? {}, lb = (to as { layout?: Props }).layout ?? {};
  for (const k of new Set([...Object.keys(la), ...Object.keys(lb)])) if (k !== 'visibility' && (!from || !same(la[k], lb[k]))) setLayout(id, k, lb[k]);
  const fa = (from as { filter?: unknown } | null)?.filter, fb = (to as { filter?: unknown }).filter;
  if (!from || !same(fa, fb)) m.setFilter(id, (fb ?? null) as ExpressionSpecification | null);
  if (!from || from.minzoom !== to.minzoom || from.maxzoom !== to.maxzoom) m.setLayerZoomRange(id, to.minzoom ?? 0, to.maxzoom ?? 24);
}

/** The module layers of a new module list (or of a step look that draws other layers) made from the ones on the map:
 *  the layers no longer asked for are hidden (kept for a later step), the ones asked for again shown with their values
 *  set, the kept ones take the values that differ, only the layers never drawn are added (once), a layer whose type or
 *  source changed is added again. The order is the one addModules gives (the modules' order, under the labels). False,
 *  with nothing changed, when the map's layers were not drawn by addModules (the caller adds them all again). The
 *  caller sets moduleExtras after. */
export function reconcileModules(m: MLMap, place: Place, theme: Theme, modules: OdModule[], variant: Record<string, string> = {}, epoch?: number): boolean {
  const owned = ownedOf.get(m);
  if (!owned) return false;
  const wanted = new Map<string, { mod: OdModule; spec: ModuleLayer }>();
  for (const mod of modules) for (const layer of drawnLayers(place, mod, theme, variant[mod.id])) { const spec = moduleLayerSpec(place, mod, layer, epoch); if (!wanted.has(spec.id)) wanted.set(spec.id, { mod, spec }); }
  const shownBefore = new Set([...owned.values()].filter((o) => !o.hidden).map((o) => o.mod));
  // not asked for: hidden; asked for by another module or with another type or source: removed (added below)
  for (const [id, o] of owned) {
    const w = wanted.get(id);
    if (!m.getLayer(id)) { owned.delete(id); continue; }
    if (w && w.mod.id === o.mod && shapeKey(w.spec) === shapeKey(o.spec)) continue;
    if (w) { m.removeLayer(id); owned.delete(id); continue; }
    if (!o.hidden) { m.setLayoutProperty(id, 'visibility', 'none'); o.hidden = true; }
  }
  const base = m.getStyle().layers;
  const ownBuildings = modules.some((mod) => mod.requires.includes('buildings'));
  for (const l of base) if ('source-layer' in l && l['source-layer'] === 'building') m.setLayoutProperty(l.id, 'visibility', ownBuildings ? 'none' : 'visible');
  const before = firstLabel(m);
  const roads = firstRoad(m);
  for (const mod of modules) {
    for (const id of [...mod.requires, ...(mod.optional ?? [])]) addSource(m, place, id);
    if (mod.loader && !shownBefore.has(mod.id)) void import('./json-sources').then(({ loadJsonSource }) => loadJsonSource(m, place, mod.requires[0], mod, latest(m).time, fxOf(latest(m).theme ?? undefined).trails.generalAviation));
  }
  for (const [id, { mod, spec }] of wanted) {
    const o = owned.get(id);
    if (o) {
      // kept: the values that differ; shown again: every value (what happened to it while hidden is not known)
      setSpec(m, id, o.hidden ? null : o.spec, spec);
      const vis = (l: ModuleLayer) => ((l as { layout?: Props }).layout?.visibility as 'visible' | 'none' | undefined) ?? 'visible';
      if (o.hidden || vis(o.spec) !== vis(spec)) m.setLayoutProperty(id, 'visibility', vis(spec));
      owned.set(id, { mod: mod.id, spec, hidden: false });
      continue;
    }
    if ('source' in spec && typeof spec.source === 'string' && !m.getSource(spec.source)) continue;
    m.addLayer(spec, layerBefore(spec, before, roads));
    owned.set(id, { mod: mod.id, spec, hidden: false });
    if ((spec as { metadata?: Record<string, unknown> }).metadata?.['od:block-labels']) void import('./clip-declutter').then((x) => { if (m.getLayer(spec.id)) { x.labelBlock(m, spec as Parameters<typeof x.labelBlock>[1]); x.raiseLabelBlocks(m); } });
  }
  // the order addModules gives: moved only when it differs
  const ids = [...wanted.keys()].filter((id) => m.getLayer(id));
  const at = new Map(m.getStyle().layers.map((l, i) => [l.id, i] as const));
  if (ids.some((id, i) => i > 0 && at.get(ids[i - 1])! > at.get(id)!)) for (const id of ids) m.moveLayer(id, layerBefore(wanted.get(id)!.spec, before, roads));
  return true;
}

/** A look that changes only values (the generalization by zoom: the buildings one neutral colour on a wide view) taken
 *  in place by the kept `od:` layers: the paint, layout, filter and zoom range set where the two looks differ, nothing
 *  removed or added. False, with nothing changed, when the two looks do not draw the same layers: the caller adds them
 *  again (addModules). */
export function restyleModules(m: MLMap, place: Place, from: Theme, to: Theme, modules: OdModule[], variant: Record<string, string> = {}, epoch?: number): boolean {
  const pairs: [ModuleLayer, ModuleLayer][] = [];
  for (const mod of modules) {
    const a = drawnLayers(place, mod, from, variant[mod.id]), b = drawnLayers(place, mod, to, variant[mod.id]);
    if (a.length !== b.length) return false;
    for (let i = 0; i < b.length; i++) {
      const sa = moduleLayerSpec(place, mod, a[i], epoch), sb = moduleLayerSpec(place, mod, b[i], epoch);
      if (sa.id !== sb.id || sa.type !== sb.type || ('source' in sa ? sa.source : '') !== ('source' in sb ? sb.source : '') || JSON.stringify((sa as { 'source-layer'?: string })['source-layer']) !== JSON.stringify((sb as { 'source-layer'?: string })['source-layer'])) return false;
      const has = !!m.getLayer(sb.id);
      // a layer on a source the place has must be on the map; one on a missing optional source stays out, as in addModules
      if (!has && !('source' in sb && typeof sb.source === 'string' && !m.getSource(sb.source))) return false;
      if (has) pairs.push([sa, sb]);
    }
  }
  const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);
  // the values come from the module's own layer specs, so they are valid for their property
  const setPaint = m.setPaintProperty.bind(m) as (id: string, k: string, v: unknown) => void;
  const setLayout = m.setLayoutProperty.bind(m) as (id: string, k: string, v: unknown) => void;
  for (const [a, b] of pairs) {
    const pa = (a as { paint?: Record<string, unknown> }).paint ?? {}, pb = (b as { paint?: Record<string, unknown> }).paint ?? {};
    for (const k of new Set([...Object.keys(pa), ...Object.keys(pb)])) if (!same(pa[k], pb[k])) setPaint(b.id, k, pb[k]);
    const la = (a as { layout?: Record<string, unknown> }).layout ?? {}, lb = (b as { layout?: Record<string, unknown> }).layout ?? {};
    for (const k of new Set([...Object.keys(la), ...Object.keys(lb)])) if (!same(la[k], lb[k])) setLayout(b.id, k, lb[k]);
    const fa = (a as { filter?: unknown }).filter, fb = (b as { filter?: unknown }).filter;
    if (!same(fa, fb)) m.setFilter(b.id, (fb ?? null) as ExpressionSpecification | null);
    if (a.minzoom !== b.minzoom || a.maxzoom !== b.maxzoom) m.setLayerZoomRange(b.id, b.minzoom ?? 0, b.maxzoom ?? 24);
    const o = ownedOf.get(m)?.get(b.id);
    if (o) o.spec = b;
  }
  return true;
}

/** Adds the place's sources and the modules' layers: above every road and area of the basemap, under its labels. */
export function addModules(m: MLMap, place: Place, theme: Theme, modules: OdModule[], labels?: FeatureCollection, variant: Record<string, string> = {}, epoch?: number, storyFx?: FeatureCollection) {
  addModuleLayers(m, place, theme, modules, variant, epoch);
  moduleExtras(m, place, theme, modules, labels, storyFx);
}

/** The `od:` part of addModules: every module layer removed and the listed modules' layers added, with their sources. */
export function addModuleLayers(m: MLMap, place: Place, theme: Theme, modules: OdModule[], variant: Record<string, string> = {}, epoch?: number) {
  for (const layer of m.getStyle().layers.filter((l) => l.id.startsWith('od:'))) m.removeLayer(layer.id);
  const owned = new Map<string, OwnedLayer>();
  ownedOf.set(m, owned);
  const base = m.getStyle().layers;
  for (const l of base) {
    if ('source-layer' in l && l['source-layer'] === 'building') m.setLayoutProperty(l.id, 'visibility', 'visible');
  }
  const before = firstLabel(m);
  const roads = firstRoad(m);
  for (const mod of modules) {
    // Sources are named per place, so switching places never reuses another city's data.
    for (const id of [...mod.requires, ...(mod.optional ?? [])]) addSource(m, place, id);
    if (mod.loader) void import('./json-sources').then(({ loadJsonSource }) => loadJsonSource(m, place, mod.requires[0], mod, latest(m).time, fxOf(latest(m).theme ?? undefined).trails.generalAviation));
    // Our buildings replace the basemap's own (no doubles under the extrusions).
    if (mod.requires.includes('buildings')) {
      for (const l of base) if ('source-layer' in l && l['source-layer'] === 'building') m.setLayoutProperty(l.id, 'visibility', 'none');
    }
    for (const layer of drawnLayers(place, mod, theme, variant[mod.id])) {
      const spec = moduleLayerSpec(place, mod, layer, epoch);
      // A layer on an optional source the place does not have is simply not drawn.
      if ('source' in spec && typeof spec.source === 'string' && !m.getSource(spec.source)) continue;
      m.addLayer(spec, layerBefore(spec, before, roads));
      owned.set(spec.id, { mod: mod.id, spec, hidden: false });
      if ((spec as { metadata?: Record<string, unknown> }).metadata?.['od:block-labels']) void import('./clip-declutter').then((x) => { if (m.getLayer(spec.id)) { x.labelBlock(m, spec as Parameters<typeof x.labelBlock>[1]); x.raiseLabelBlocks(m); } });
    }
  }
}

/** What goes with the module layers, set again when a step's fx changes while the `od:` layers stay: the street light
 *  spill, the pressed streets, the neighbourhood labels, the story marks, the terrain (set only when it changes,
 *  ensure-terrain.ts), the valley and the lit windows over the extrusions. Each one sets its layers in place or adds
 *  the missing ones. */
export function moduleExtras(m: MLMap, place: Place, theme: Theme, modules: OdModule[], labels?: FeatureCollection, storyFx?: FeatureCollection) {
  const before = firstLabel(m);
  // The street light spill goes back above the module layers.
  placeStreetSpill(m, before, theme);
  // The streets pressed into the aerial photo, while it is on.
  if (m.getLayer('od:ortofoto') || m.getLayer('fx:pressed-dark')) void import('./pressed-streets').then((x) => x.setPressedStreets(m, before));
  setSubunitLabels(m, place, theme, labels);
  setStoryFx(m, place, theme, storyFx);
  // 3D terrain: a module's own, else the default relief (terrainWanted).
  const full = terrainWanted(m, place, theme, modules);
  setFullTerrain(m, full);
  const v = valleyNow(fxOf(theme).contourLines);
  const k = full && v ? v.terrain : 1;
  const flat = !full && terrainFlatProbe() && !fxOff('terrain') && m.getSource(`${place.id}/terrain`) ? { source: terrainSourceOf(m, place, terrainZOverride() || fxOf(theme).terrain.maxzoom), exaggeration: 0 } : null;
  ensureTerrain(m, full && k > 0 && !fxOff('terrain') ? { ...full, exaggeration: full.exaggeration * k } : flat);
  if (v) applyValley(m, v.others, v.terrain); else reapplyValley(m);
  // The lit windows back over the extrusions just added (they were added once, under the first label, and
  // every re-add of the module's layers landed above them).
  liftWindows(m);
}

/** The effects a theme names, plus the story's, added once per style, under the module layers. */
export function addEffects(m: MLMap, place: Place, theme: Theme, extra: string[] = [], outline?: Outline | null) {
  const fx = new Set([...(theme.effects ?? []), ...extra]);
  addHillshade(m, place, theme);
  addNightGround(m, theme);
  hypsoLast.delete(m);
  setHypso(m, place, theme, hypsoRange(m));
  setValleyFog(m, place, theme);
  // Relief as in QGIS: the technique's tiles load only in its mode (or to take the layer away).
  const relief = fxOf(theme).relief.mode;
  if (relief === 'light' || m.getLayer('fx:relief-light')) void import('./relief-light-tiles').then(({ setReliefLight }) => { if (m.getStyle()) setReliefLight(m, place, theme); });
  if ((relief !== 'off' && relief !== 'wireframe' && relief !== 'light') || m.getLayer('fx:relief-analysis')) void import('./relief-tiles').then(({ setReliefAnalysis }) => { if (m.getStyle()) setReliefAnalysis(m, place, theme); });
  spaceStreetNames(m, theme);
  styleWaterNames(m, theme);
  if (fxOf(theme).labels.hierarchy) void import('./label-classes').then((x) => x.styleLabelClasses(m, theme));
  setWaterlines(m, place, theme);
  setKerbs(m, place, theme);
  if (DRAPE_FLAG.enabled) setTunnelsOnTerrain(m); // Tunnel lines faded while on the 3D terrain (core/drape-flag.ts)
  setCityTrees(m, place, theme);
  if (fx.has('carriageways')) addCarriageways(m, firstLabel(m), theme);
  if (fx.has('street-halo')) addStreetHalo(m, firstLabel(m), theme);
  if (fx.has('suburb-boxes')) addSuburbBoxes(m, theme);
  setBoundaryMask(m, place, theme, fx.has('boundary-mask') ? outline ?? null : null, firstLabel(m));
  setBoundaryLine(m, place, theme, fx.has('boundary-mask') ? null : outline ?? null, firstLabel(m));
  setInnerGlow(m, place, theme, outline ?? null, firstLabel(m));
}

/** Cuts the layers of modules with epochs at the year shown (objects without the field stay); undefined = all. */
export function applyEpoch(m: MLMap, theme: Theme, modules: OdModule[], variant: Record<string, string> = {}, epoch?: number) {
  for (const mod of modules) {
    if (!mod.epochs) continue;
    for (const layer of mod.layers(theme, variant[mod.id])) {
      const id = `od:${layer.id}`;
      // a raster layer (the planet tier's epoch tiles) has no field to cut: it shows every epoch, as the legend of the tier says
      if (!m.getLayer(id) || layer.type === 'raster') continue;
      const base = 'filter' in layer ? (layer.filter as ExpressionSpecification | undefined) : undefined;
      // A '-nou' layer shows only what is new since the step before (hatched); hidden without a window.
      if (layer.id.endsWith('-nou')) {
        const w = newWindow(mod.epochs.values, epoch);
        const f = mod.epochs.field;
        m.setFilter(id, w ? ['all', ['>', ['get', f], w[0]], ['<=', ['get', f], w[1]]] : ['==', ['get', f], -1]);
        continue;
      }
      const cut: ExpressionSpecification | undefined = epoch === undefined ? undefined : ['any', ['!', ['has', mod.epochs.field]], ['<=', ['get', mod.epochs.field], epoch]];
      m.setFilter(id, cut && base ? ['all', base, cut] : cut ?? base ?? null);
    }
  }
}

/** Raster modules can be faded (the old maps, the heat): applied to every raster layer of the module. */
export function applyOpacity(m: MLMap, theme: Theme, modules: OdModule[], opacity: Record<string, number> = {}, place?: Place) {
  const look = fxOf(theme).uncertainty;
  for (const mod of modules) {
    const v = opacity[mod.id] ?? 1;
    // Uncertainty as transparency: only when on, so the default map keeps every layer's own opacity.
    const k = look.enabled && place ? certaintyOf(mod, place, look).k : 1;
    for (const l of mod.layers(theme)) {
      const id = `od:${l.id}`;
      if (!m.getLayer(id)) continue;
      // A layer drawn from a global set (the map's copy of a place) at its step's look; null for the place's own
      const g = place ? sourceLook(place, l as { source?: unknown }) : null, gk = g?.k ?? 1;
      if (l.type === 'raster') { m.setPaintProperty(id, 'raster-opacity', v * k * gk); continue; }
      // A module named in `opacity` (a story step's fade) scales its vector layers too; the others as before
      const named = mod.id in opacity;
      if (g?.dash && l.type === 'line') m.setPaintProperty(id, 'line-dasharray', g.dash);
      if (k === 1 && !named && gk === 1) continue;
      const paint = (l as { paint?: Record<string, unknown> }).paint ?? {};
      for (const prop of OPACITY_PROPS[l.type] ?? []) m.setPaintProperty(id, prop as never, scaled(paint[prop], k * gk * (named ? v : 1)) as never);
      // And their edges go to smoke.
      const smoke = look.smoke ? edgeSmoke(l.type, k) : null;
      if (smoke && paint[smoke.prop] === undefined) m.setPaintProperty(id, smoke.prop as never, smoke.value as never);
    }
  }
  // The trees toward a silhouette in a dense height fog (their own colour back when it is off).
  const ink = silhouetteK(fxOf(theme).fogHeight, fxOf(theme).fog.silhouette ?? 0);
  for (const mod of modules.filter((x) => x.id === 'copaci')) {
    for (const l of mod.layers(theme)) {
      const id = `od:${l.id}`, color = (l as { paint?: Record<string, unknown> }).paint?.['circle-color'];
      if (l.type === 'circle' && m.getLayer(id) && typeof color === 'string') m.setPaintProperty(id, 'circle-color', ink ? mixHex(color, SILHOUETTE_INK, ink) : color);
    }
  }
}

/** The real weather at the clock's hour: the rain or snow that fell, the streets wet after rain, the snow on the roofs;
 *  only redone when the hour changes. */
const weatherHour = new WeakMap<MLMap, string>();
function applyWeather(m: MLMap, place: Place, theme: Theme, t?: string) {
  const fx = fxOf(theme);
  const real = fx.precip.source === 'real' || fx.snow.cover === 'real';
  const key = `${place.id}|${JSON.stringify([fx.precip, fx.snow])}|${real ? (t ?? '').slice(0, 13) : '-'}`;
  if (weatherHour.get(m) === key) return;
  weatherHour.set(m, key);
  if (fx.precip.source === 'real') precipLater(m, theme, t);
  const wet = fx.precip.source === 'real' && fx.precip.wetStreets && !!weatherNow(place, t)?.wet;
  setWetStreets(m, wet, firstLabel(m));
  windowsOf.get(m)?.setWet(wet);
  roofsOf.get(m)?.setSnow(snowAt(theme, place, t));
}

/** One clock for the scene: the sun gives the light, the sky and the street lights. */
/** The clock last applied to a map (the clip's, in Play and in the export), for
 *  the layers that light themselves from it (map/solar-panels.ts); latest(m).time is the page's, not the clip's. */
import { clockNow } from './clock-now';
export { clockNow };
export function applyTime(m: MLMap, place: Place, theme: Theme, t?: string) {
  if (t) clockNow.set(m, t);
  const sun = sunAt(place, t);
  // `&skiptime=light,sky,dawn,halo,hillshade` leaves those parts of the clock out, to find which one does it
  const skip = import.meta.env.DEV && typeof location !== 'undefined' ? new Set((new URLSearchParams(location.search).get('skiptime') ?? '').split(',')) : new Set<string>();
  if (!skip.has('light')) applyLight(m, sun, theme);
  // A mono building colour with a night colour turns from one to the
  // other with the real Sun (night under -6 degrees, day from +2), on the clip's clock, frame by frame
  { const ex = fxOf(theme).extrusion as { mode?: string; color?: string; nightColor?: string; dayFrom?: number };
    if (ex.mode === 'mono' && ex.nightColor && ex.color) {
      const e = dayShare(sun.altitude, ex.dayFrom), c = mix([ex.nightColor, ex.color], [1 - e, e]);
      for (const id of ['od:cladiri-3d', 'od:cladiri-3d-parts']) if (m.getLayer(id) && m.getPaintProperty(id, 'fill-extrusion-color') !== c) m.setPaintProperty(id, 'fill-extrusion-color', c);
    } }
  // The globe of the start screen keeps its own black sky, without fog (it would draw a false day / night line).
  if (!onHomeScreen.has(m) && !skip.has('sky')) applySky(m, theme, sun);
  // The dawn on the same theme while fx.sunriseFront is on (the light, the sky, the shadows' fade).
  if (!skip.has('dawn')) applyDawn(m, place, theme, t, !onHomeScreen.has(m));
  if (!skip.has('halo')) setStreetHalo(m, sun, theme);
  if (!skip.has('hillshade')) setHillshadeSun(m, sun, theme);
  // The firefly look's lamps breathe on the clock (fx.firefly.twinkle; nothing while it is 0 or the look is off).
  if (fxOf(theme).firefly.enabled && (fxOf(theme).firefly.twinkle > 0 || fxOf(theme).firefly.bySun)) void import('./firefly').then((x) => { if (m.getStyle()) x.tickFirefly(m, theme, clockSeconds(place, t), sun.altitude); });
  // Windows: the share lit at that hour, and only once the sun is down.
  const hour = t ? Number(t.slice(11, 13)) + Number(t.slice(14, 16)) / 60 : placeSeconds(new Date(), place.timezone) / 3600;
  windowsOf.get(m)?.setTime(windowShare(litShare(hour), fxOf(theme).windows.shareScale), nightLights(theme, sun), trafficShare(hour) * fxOf(theme).transit.carShare);
  // With the sunrise front the lights go out with the dawn, over the night theme's floor (fx.sunriseFront.dimLights).
  { const dn = dawnLights(theme, sun.altitude); if (dn !== null) windowsOf.get(m)?.setTime(windowShare(litShare(hour), fxOf(theme).windows.shareScale), dn, trafficShare(hour) * fxOf(theme).transit.carShare); }
  windowsOf.get(m)?.setInk(fxOf(theme).ink.enabled ? fxOf(theme).ink : null, sunLocal(sun.azimuth, sun.altitude));
  windowsOf.get(m)?.setBuildingStyle(fxOf(theme).buildingStyle, fxOf(theme).extrusion.mode, sunLocal(sun.azimuth, sun.altitude));
  roofsOf.get(m)?.setSun(sunLocal(sun.azimuth, sun.altitude));
  facadesOf.get(m)?.setSun(sunLocal(sun.azimuth, sun.altitude));
  { const sky = skyFor(theme, sun); facadesOf.get(m)?.setSky(sky.horizon, sky.sky, sky.fog); volumesOf.get(m)?.setSky(sky.fog, sky.horizon, sky.sky); windowsOf.get(m)?.setSky(sky.fog); }
  // The haze toward the sun on the Three layers' aerial perspective (fx.aerial.sun; null = off, capped by quality).
  { const sw = sunwardFor(fxOf(theme).aerial, sun, warm(theme), qualityLevel(m)); facadesOf.get(m)?.setAerialSun(sw); volumesOf.get(m)?.setAerialSun(sw); windowsOf.get(m)?.setAerialSun?.(sw); }
  // The realistic facade on the volumes takes the same clock: the real sun, the blue hour, the windows' share.
  { const v = volumesOf.get(m); if (v) { v.setSun(sunLocal(sun.azimuth, sun.altitude), sun.altitude, fxOf(theme).blueHour); v.setTime(windowShare(litShare(hour), fxOf(theme).windows.shareScale), nightLights(theme, sun)); } }
  maquettesOf.get(m)?.setSun(sunLocal(sun.azimuth, sun.altitude));
  // The realism themes' one light of this moment, for every Three layer of the map (map/realism-light.ts)
  applyRealismLight(m, place, theme, sun, t);
  flagsOf.get(m)?.setWind(wind10Now(place, t));
  smokeOf.get(m)?.setWind(wind10Now(place, t));
  conesOf.get(m)?.setSun(sun.azimuth, sun.altitude);
  // The water mirror follows the clock too: the glint's sun, and the sky of the moment in the water
  // where the look asks (fx.waterMirror.sky 'moment'), the clouds' tint of the hour with it.
  reflectionsOf.get(m)?.setMoment(sun, skyFor(theme, sun), cloudTint(theme, sun));
  setBlueHour(m, place, theme, sun.altitude, !!volumesOf.get(m)?.drawsWindows);
  // The trees' colour by the clock's real season, when the look asks.
  if (fxOf(theme).treeSeason && m.getLayer('od:copaci')) m.setPaintProperty('od:copaci', 'circle-color', treeColourExpression(t ? t.slice(0, 10) : wallClock(new Date(), place.timezone).date) as never);
  lampsOf.get(m)?.setNight(sun.night);
  streetSurfaceOf.get(m)?.setSun(sunLocal(sun.azimuth, sun.altitude), sun.night, skyFor(theme, sun).horizon);
  // fx.realismMax.wetSource 'real': the ground is wet only while the hour's weather says so (core/realism-max.ts groundWetness)
  streetSurfaceOf.get(m)?.setWeather(weatherNow(place, t));
  // The renatured banks and the rain gardens in the same Sun.
  renewalOf.get(m)?.setSun(sunLocal(sun.azimuth, sun.altitude), sun.night, skyFor(theme, sun).horizon);
  if (m.getLayer('od:gust')) {
    const wc = t ? { date: t.slice(0, 10), hours: Number(t.slice(11, 13)), minutes: Number(t.slice(14, 16)) } : wallClock(new Date(), place.timezone);
    const op = openOpacity(openSlot(wc.date, wc.hours, wc.minutes)) as never;
    m.setPaintProperty('od:gust', 'circle-opacity', op);
    m.setPaintProperty('od:gust', 'circle-stroke-opacity', op);
    if (m.getLayer('od:gust-halo')) m.setPaintProperty('od:gust-halo', 'circle-opacity', ['*', 0.5, op] as never);
  }
  carsOf.get(m)?.setHour(hour);
  // The scenario's layer takes the page's clock (its time outside a clip) and the night (its lights).
  { const tl = trafficLayerOf.get(m); if (tl) { tl.setHour(t ? hour + Number(t.slice(17, 19) || 0) / 3600 : hour); tl.setNight(sun.night); } }
  // The smell rings follow the hour's wind and the month's flowers; the petals the date and the wind.
  if (petalsOf.get(m)) { const w = wind10Now(place, t); petalsOf.get(m)!.setMoment(t ? t.slice(0, 10) : wallClock(new Date(), place.timezone).date, w ? [Math.sin(((w.from + 180) * Math.PI) / 180) * w.kmh / 3.6, Math.cos(((w.from + 180) * Math.PI) / 180) * w.kmh / 3.6] : [0, 0]); }
  if (m.getSource('fx:smell-rings')) void import('./smell-rings').then((x) => x.setSmellRings(m, place, theme, true, t));
  // The leaves' season follows the clock's date, their drift the clouds' wind at that hour.
  if (leavesOf.get(m)) { const c = cloudLookAt(theme, place, t); const w = (c.wind * Math.PI) / 180; leavesOf.get(m)!.setMoment(t ? t.slice(0, 10) : wallClock(new Date(), place.timezone).date, [Math.sin(w) * c.drift, Math.cos(w) * c.drift]); }
  void import('./shop-fronts').then((x) => x.setShopFronts(m, place, theme, sun.night));
  if (fxOf(theme).shopSigns.enabled || m.getLayer('three:shop-signs')) void import('./shop-signs').then((x) => x.setShopSigns(m, place, theme));
  pulsesOf.get(m)?.setClock(clockSeconds(place, t));
  applyWeather(m, place, theme, t);
  fogOf.get(m)?.setColor(skyFor(theme, sun).fog);
  // Points 198 / 205: fog and an overcast sky that follow the real weather of the hour, when the look asks.
  if (fxOf(theme).fogHeight.whenReal) void setHeightFog(m, theme, firstLabel(m));
  if (fxOf(theme).overcast) void realWeatherFlags(place, t).then(({ overcast }) => {
    if (overcast !== true || sun.altitude <= 0 || !m.getStyle()) return;
    // Flat light from above and a grey-white sky: no hard shading in an overcast day.
    m.setLight({ anchor: 'map', position: [1.15, 0, 10], intensity: 0.18, color: '#e8eaec' });
    const grey = { 'sky-color': '#c9cdd1', 'horizon-color': '#e2e4e6', 'fog-color': '#d6d9dc' } as never;
    if (!onHomeScreen.has(m) && !deferSky(m, grey)) m.setSky(grey);
  });
  cloudsOf.get(m)?.setSun(sun.azimuth, sun.altitude, cloudTint(theme, sun));
  // The volumetric sea of sound: lit by the sun by day, by the city from below at night.
  const vol = volumeOf.get(m)?.layer as { setSun?: (az: number, alt: number) => void } | undefined;
  vol?.setSun?.(sun.azimuth, sun.altitude);
  if (fxOf(theme).clouds.source === 'real') cloudsOf.get(m)?.setLook(cloudLookAt(theme, place, t), cloudTint(theme, sun));
  // The Sun's path: its day and its Sun follow the clock.
  void sunArcAt(m, place, theme, t);
  // The Sun's disc: its direction follows the clock; nothing without its layer.
  sunDiscTick(m, place, t);
  // The modeled movement follows the clock and the Sun (map/mobility.ts).
  if (m.getLayer('three:mobility')) void import('./mobility').then((x) => x.tickMobility(m, place, t));
  // The light trails follow the clock (M4); a new date on the clock brings the recorded day nearest to it.
  const trails = trailsOf.get(m);
  if (trails) {
    const sec = secondsOfDay(t);
    trails.setClock(sec ?? placeSeconds(new Date(), place.timezone));
    const mod = latest(m).modules.find((x) => x.effect === 'trails');
    if (mod) void import('./json-sources').then(({ loadJsonSource }) => loadJsonSource(m, place, mod.requires[0], mod, t, fxOf(theme).trails.generalAviation));
  }
}

/**
 * Runs `fn` once the style can take layers: now, or at the next idle (isStyleLoaded() is false while any source is
 * still loading, and style.load may already be behind us). With `again`, also after every style load, since a theme
 * change drops what was added. Gives back the undo, which also drops a wait not yet run.
 */
export function onStyle(m: MLMap, fn: () => void, again = false): () => void {
  if (m.isStyleLoaded()) fn(); else m.once('idle', fn);
  if (again) m.on('style.load', fn);
  return () => { m.off('idle', fn); if (again) m.off('style.load', fn); };
}

/** The style itself is in, so layers can be added, even while tiles still load (isStyleLoaded() waits for those too). */
export function styleIn(m: MLMap): boolean {
  // A private field, feature-detected: without it, the public isStyleLoaded() (later, it waits for the tiles too).
  const style = (m as unknown as { style?: { _loaded?: unknown } }).style;
  return style && typeof style._loaded === 'boolean' ? style._loaded : !!m.isStyleLoaded();
}

/** Runs `fn` now if the style is in, else when it loads; the undo drops a wait not yet run. */
export function onStyleLoad(m: MLMap, fn: () => void): () => void {
  if (styleIn(m)) fn(); else m.once('style.load', fn);
  return () => { m.off('style.load', fn); };
}
