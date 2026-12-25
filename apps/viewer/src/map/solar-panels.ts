import type { Map as MLMap } from 'maplibre-gl';
import { animSeconds } from '../core/anim-clock';
import { dataUrl as sourceUrl } from '@orizont3d/data/data';
import { sunLocal } from '../core/ink';
import { fromLocalMetres, heroRoofOf, onSolarPanels, solarPanelsLook, type HeroRoof } from '../core/solar-panels';
import { hash01, PARK_TREES, type PlacedTree } from '../core/ez-trees';
import { fxOf } from '../core/fx';
import { SOLAR } from '../../../../modules/energie/index';
import { treeLodLook } from '../three/trees/tree-lod';
import type { Place, Theme } from '../core/types';
import { skyFor, sunAt } from './atmosphere';
import { clockNow } from './style-layers';

export const SOLAR_PANELS_LAYER = 'three:solar-panels';
const TERRACE_SRC = 'fx:hero-terrace', TERRACE_LAYER = 'fx:hero-terrace', TERRACE_TREES = 'three:hero-terrace-trees';
// The hero roof as an opaque slab drawn over the roads
const CAP_SRC = 'fx:hero-roof-cap', CAP_LAYER = 'fx:hero-roof-cap', CAP_COLOUR = '#59626d', CAP = 0.2;
// 14:15: its parapet, in the building's colour
const PARAPET_SRC = 'fx:hero-parapet', PARAPET_LAYER = 'fx:hero-parapet';
const TERRACE_GREEN = '#5d7a4c', TERRACE_CAP = 0.35, PLANTER = 0.45;
const TERRACE_TREE_LOOK = { ...PARK_TREES, enabled: true, height: [3, 4.5] as [number, number], max: 60 };
// 13:06 ("the streets show through the panels"): the hero roof's slab, terrace, trees and panels drawn
// last, over the roads, the traffic and the power lines' glow (2D layers drawn after the 3D ones paint over them)
const HERO_CLOUDS_LAYER = 'three:hero-clouds';
const ON_TOP = [CAP_LAYER, PARAPET_LAYER, TERRACE_LAYER, TERRACE_TREES, SOLAR_PANELS_LAYER];
const lifted = new WeakSet<MLMap>();
let lifting = false;
export function heroOnTop(m: MLMap) {
  if (lifting || !m.getStyle()) return;
  // 13:35 ("this page is slowing down Firefox"): the style's own order with the custom layers in it
  // (getStyle() leaves the custom ones out, so the check never held and each move fired styledata again)
  const ids = (m as unknown as { getLayersOrder?: () => string[] }).getLayersOrder?.() ?? [];
  const ours = ON_TOP.filter((id) => m.getLayer(id));
  if (!ours.length || !ids.length || ids.slice(-ours.length).join('|') === ours.join('|')) return;
  lifting = true;
  try { for (const id of ours) m.moveLayer(id); } finally { lifting = false; }
}
function keepOnTop(m: MLMap) { if (lifted.has(m)) return; lifted.add(m); m.on('styledata', () => heroOnTop(m)); }
let pregrown: Promise<unknown> | null = null;
export function pregrowTerrace() {
  pregrown ??= import('../three/trees/grow-async').then((g) => g.growVariants(TERRACE_TREE_LOOK.variants.map((name, i) => ({ name, seed: TERRACE_TREE_LOOK.seed + i, detail: (TERRACE_TREE_LOOK as unknown as { detail?: never }).detail })), 12000)).catch(() => undefined);
  return pregrown;
}
function dropTerrace(m: MLMap) { for (const id of [TERRACE_TREES, TERRACE_LAYER, CAP_LAYER, PARAPET_LAYER, HERO_CLOUDS_LAYER]) if (m.getLayer(id)) m.removeLayer(id); heroClouds.delete(m); for (const id of [TERRACE_SRC, CAP_SRC, PARAPET_SRC]) if (m.getSource(id)) m.removeSource(id); }
/** 13:35: the slab in the step's building colour, in the data's gold on the step that lights it first
 *  (`fx.solarPanels.cap: 'gold'`). */
function capColour(theme: Theme): string {
  const look = solarPanelsLook(theme) as { cap?: string };
  if (look.cap === 'gold') return SOLAR[theme.mode === 'dark' ? 'dark' : 'light'];
  return fxOf(theme).extrusion.color || CAP_COLOUR;
}
/** 14:45: the slab turns gold when the energy frame lights the hero roof, and back to the building colour otherwise
 *  (map/energy-look.ts calls it on every frame). */
let capBuilding = CAP_COLOUR;
export function heroCapGold(m: MLMap, gold: boolean) {
  if (!m.getLayer(CAP_LAYER)) return;
  const want = gold ? SOLAR.dark : capBuilding;
  if (m.getPaintProperty(CAP_LAYER, 'fill-extrusion-color') !== want) m.setPaintProperty(CAP_LAYER, 'fill-extrusion-color', want);
}
export function paintCap(m: MLMap, theme: Theme) {
  capBuilding = fxOf(theme).extrusion.color || CAP_COLOUR;
  if (m.getLayer(CAP_LAYER)) m.setPaintProperty(CAP_LAYER, 'fill-extrusion-color', capColour(theme));
  if (m.getLayer(PARAPET_LAYER)) m.setPaintProperty(PARAPET_LAYER, 'fill-extrusion-color', fxOf(theme).extrusion.color || CAP_COLOUR);
}
/** In The Clouds' clouds near the hero roof (three/hero-clouds-layer.ts), on the hero steps. */
const heroClouds = new WeakMap<MLMap, import('../three/hero-clouds-layer').HeroCloudsLayer>();
/** The last sky tint `dress` gave (the clouds arrive async, after a fixed-time step has already dressed). */
const heroTint = new WeakMap<MLMap, [string, number]>();
async function addHeroClouds(m: MLMap, roof: HeroRoof, before?: string) {
  if (heroClouds.has(m) || m.getLayer(HERO_CLOUDS_LAYER)) return;
  const { HeroCloudsLayer, HERO_CLOUDS_BEARING } = await import('../three/hero-clouds-layer');
  if (heroClouds.has(m) || !m.getStyle()) return;
  const layer = new HeroCloudsLayer(roof.center, HERO_CLOUDS_BEARING);
  const tint = heroTint.get(m); if (tint) layer.setTint(...tint);
  heroClouds.set(m, layer);
  m.addLayer(layer, before && m.getLayer(before) ? before : undefined);
}
async function addTerrace(m: MLMap, roof: HeroRoof, before?: string, theme?: Theme) {
  void addHeroClouds(m, roof, before);
  if (!m.getStyle()) return;
  const h = roof.h ?? 9;
  if (!m.getLayer(CAP_LAYER) && roof.rings.length) {
    const ring = (r: [number, number][]) => { const ll = r.map(([x, y]) => fromLocalMetres(x, y, roof.center)); return [...ll, ll[0]]; };
    m.addSource(CAP_SRC, { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: roof.rings.map((r) => ring(r as [number, number][])) } } });
    m.addLayer({ id: CAP_LAYER, type: 'fill-extrusion', source: CAP_SRC, paint: { 'fill-extrusion-color': theme ? capColour(theme) : CAP_COLOUR, 'fill-extrusion-base': h - 0.05, 'fill-extrusion-height': h + CAP, 'fill-extrusion-opacity': 1 } }, before && m.getLayer(before) ? before : undefined);
  }
  if (!m.getLayer(PARAPET_LAYER) && roof.parapet?.length) {
    m.addSource(PARAPET_SRC, { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: roof.parapet } } });
    m.addLayer({ id: PARAPET_LAYER, type: 'fill-extrusion', source: PARAPET_SRC, paint: { 'fill-extrusion-color': (theme && fxOf(theme).extrusion.color) || CAP_COLOUR, 'fill-extrusion-base': h, 'fill-extrusion-height': h + (roof.parapetH ?? 0.9), 'fill-extrusion-opacity': 1 } }, before && m.getLayer(before) ? before : undefined);
  }
  if (!roof.terrace?.length || m.getLayer(TERRACE_LAYER)) return;
  m.addSource(TERRACE_SRC, { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: roof.terrace } } });
  m.addLayer({ id: TERRACE_LAYER, type: 'fill-extrusion', source: TERRACE_SRC, paint: { 'fill-extrusion-color': TERRACE_GREEN, 'fill-extrusion-base': h, 'fill-extrusion-height': h + TERRACE_CAP, 'fill-extrusion-opacity': 1 } }, before && m.getLayer(before) ? before : undefined);
  if (!roof.trees?.length) return;
  const [{ EzTreesLayer }] = await Promise.all([import('../three/ez-trees-layer'), pregrowTerrace()]);
  if (!m.getStyle() || m.getLayer(TERRACE_TREES) || !m.getLayer(TERRACE_LAYER)) return;
  const [lo, hi] = TERRACE_TREE_LOOK.height;
  const trees: PlacedTree[] = roof.trees.map(([lng, lat], k) => ({ lng, lat, z: h + PLANTER, variant: k % TERRACE_TREE_LOOK.variants.length, h: lo + (hi - lo) * hash01(k, 12, 11), rot: 6.283 * hash01(k, 7, 3) }));
  m.addLayer(new EzTreesLayer(TERRACE_TREES, trees, TERRACE_TREE_LOOK, treeLodLook(undefined)), before && m.getLayer(before) ? before : undefined);
}
type Layer = import('../three/solar-panels-layer').SolarPanelsLayer;
const layers = new WeakMap<MLMap, { place: string; layer: Layer }>();
const tokens = new WeakMap<MLMap, object>();
const roofs = new Map<string, Promise<HeroRoof | null>>();

/** The place's hero roof: its source `hero-roof`, else the file the pipeline writes next to the place's data. */
function loadRoof(place: Place): Promise<HeroRoof | null> {
  let p = roofs.get(place.id);
  if (!p) {
    const url = (place.sources as Record<string, { url?: string } | undefined>)['hero-roof']?.url ?? `data/${place.id}/hero-roof.geojson`;
    p = fetch(sourceUrl(url)).then((r) => (r.ok ? r.json() : null)).then(heroRoofOf).catch(() => null);
    roofs.set(place.id, p);
  }
  return p;
}

export async function applySolarPanels(m: MLMap, place: Place, theme: Theme, timeOf: () => string | undefined, before?: string) {
  const look = solarPanelsLook(theme);
  const token = {};
  tokens.set(m, token);
  const has = layers.get(m);
  const drop = () => { if (m.getLayer(SOLAR_PANELS_LAYER)) m.removeLayer(SOLAR_PANELS_LAYER); dropTerrace(m); };
  if (has && has.place !== place.id) { drop(); has.layer.dispose(); layers.delete(m); onSolarPanels(null); }
  if (!look.enabled) { drop(); return; }
  // The entrance starts when the step turns the panels on (the export's frame time while exporting), not when the
  // file has loaded.
  const startedAt = animSeconds();
  // 14:15: the Sun and the sky of the clip's hour on every frame (the time-lapse), only when the hour moved
  let dressedAt = '';
  const dress = (layer: Layer) => {
    // the clip's clock (Play and the export apply it with applyTime), else the page's
    const now = clockNow.get(m) ?? timeOf(), at = now ?? '';
    if (at === dressedAt) return;
    dressedAt = at;
    const sun = sunAt(place, now), sky = skyFor(theme, sun);
    layer.setSun(sunLocal(sun.azimuth, sun.altitude), sun.altitude, sun.day);
    layer.setSky(sky.horizon, sky.sky);
    heroTint.set(m, [sky.horizon, sun.day]); heroClouds.get(m)?.setTint(sky.horizon, sun.day);
  };
  const again = layers.get(m);
  if (again) {
    again.layer.setLook(look); dressedAt = ''; dress(again.layer); again.layer.onFrame = () => dress(again.layer);
    if (!m.getLayer(SOLAR_PANELS_LAYER) && m.getStyle()) { again.layer.restart(startedAt); m.addLayer(again.layer, before && m.getLayer(before) ? before : undefined); }
    void loadRoof(place).then((r) => { if (r && tokens.get(m) === token) void addTerrace(m, r, before, theme).then(() => { paintCap(m, theme); heroOnTop(m); }); });
    keepOnTop(m); heroOnTop(m);
    return;
  }
  const [{ SolarPanelsLayer }, roof] = await Promise.all([import('../three/solar-panels-layer'), loadRoof(place)]);
  if (!roof || tokens.get(m) !== token || layers.get(m) || !m.getStyle()) { if (!roof) console.info(`solar panels: ${place.id}, hero-roof.geojson MISSING (pipeline step hero-roof)`); return; }
  const layer = new SolarPanelsLayer(roof, look, startedAt);
  dress(layer);
  layer.onFrame = () => dress(layer);
  // One line in the console: the layout drawn against the count the pipeline wrote (they are the same at the default tilt).
  console.info(`solar panels: ${place.id}, ${roof.name ?? roof.id}, ${layer.count} modules drawn (file: ${roof.modules ?? 'no count'}), ${look.orientation}${roof.rotation ? ` (rows turned ${roof.rotation}°)` : ''}, tilt ${layer.drawn.tilt}, pitch ${layer.drawn.pitch.toFixed(2)} m, roof at ${roof.h ?? 'unknown height'} m`);
  m.addLayer(layer, before && m.getLayer(before) ? before : undefined);
  layers.set(m, { place: place.id, layer });
  void addTerrace(m, roof, before, theme).then(() => { paintCap(m, theme); heroOnTop(m); });
  keepOnTop(m); heroOnTop(m);
  // A clip's frame (the Play preview, paused or not, and the export) repaints the map.
  onSolarPanels(() => m.triggerRepaint());
}
