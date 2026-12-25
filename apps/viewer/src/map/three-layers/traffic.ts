import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { dataUrl, sourceShown } from '@orizont3d/data/data';
import { resolveTraffic, setTrafficOn, trafficSourceKey, trafficTag, type TrafficLookFx, type TrafficSource } from '../../core/traffic-source';
import { carsBefore } from '../../core/cars';
import { scenarioOf } from '../traffic-data';
import { setNodeBundle } from '../node-bundle';
import { trafficClock } from '../../core/traffic-source';

/** The traffic scenario's layer (three/traffic-sumo-layer.ts), while fx.trafficScenario.source asks for one of its
 *  windows ('sumo-pm', 'sumo-base') and the place has it (place.json sources traffic-pm / traffic-base). With 'model'
 *  (the default) nothing is loaded and nothing changes. When the files are missing the map keeps the hourly model and
 *  says why (core/traffic-source.ts trafficOn(map).fallback): nothing is drawn in the scenario's name. The promise
 *  resolves once the files are in, so an export waits for them (map/three-layers/three-layers.ts threeLayersReady). */
export const trafficLayerOf = new WeakMap<MLMap, import('../../three/traffic-sumo-layer').TrafficSumoLayer>();
const asked = new WeakMap<MLMap, string>();

export async function setTraffic(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).trafficScenario;
  const tag = trafficTag(look.source);
  const src = tag ? (place.sources as Record<string, { url: string; private?: boolean } | undefined>)[trafficSourceKey(tag)] : undefined;
  const has = trafficLayerOf.get(m);
  const drop = () => { if (has && m.getLayer(has.id)) m.removeLayer(has.id); trafficLayerOf.delete(m); asked.delete(m); };
  if (!tag) { drop(); dropTwin(m); setTrafficOn(m, null); setNodeBundle(m, undefined, look, null); return; }
  const source = look.source as TrafficSource;
  const state = (data: 'loading' | 'failed' | 'none') => setTrafficOn(m, { ...resolveTraffic(source, data, null, 0), asked: source, cars: look.cars, ribbons: look.ribbons, rest: look.rest });
  if (!src || !sourceShown(src)) { drop(); state('none'); return; }
  const url = dataUrl(src.url);
  asked.set(m, url);
  if (!has) state('loading');
  let data;
  try { data = await scenarioOf(source, url); }
  catch (e) {
    console.warn(`traffic: ${source} not loaded, the hourly model stays (${e instanceof Error ? e.message : String(e)})`);
    if (asked.get(m) === url) { drop(); state('failed'); }
    return;
  }
  // Another source was asked for while this one loaded, or the style went.
  if (asked.get(m) !== url || !m.getStyle()) return;
  before = carsBefore(m.getStyle()?.layers ?? [], before);
  const now = trafficLayerOf.get(m);
  if (now) {
    now.setLook(look); now.setWet(fxOf(theme).wetStreets, fxOf(theme).realismMax); now.setBoot(fxOf(theme).cyberCity.scan, place.center as [number, number]);
    if (now.scenario !== data) now.setData(data);
    if (!m.getLayer(now.id)) m.addLayer(now, before); else if (before && m.getLayer(before)) m.moveLayer(now.id, before);
    echoUnder(m, theme, now.id);
    setNodeBundle(m, data, look, trafficClock() ?? null);
    await setTwin(m, place, look, now);
    return;
  }
  const { TrafficSumoLayer } = await import('../../three/traffic-sumo-layer');
  if (trafficLayerOf.get(m) || asked.get(m) !== url || !m.getStyle()) return;
  const layer = new TrafficSumoLayer(look);
  layer.setData(data); layer.setWet(fxOf(theme).wetStreets, fxOf(theme).realismMax); layer.setBoot(fxOf(theme).cyberCity.scan, place.center as [number, number]);
  m.addLayer(layer, before);
  trafficLayerOf.set(m, layer);
  echoUnder(m, theme, layer.id);
  setNodeBundle(m, data, look, trafficClock() ?? null);
  await setTwin(m, place, look, layer);
}

/** The streets' echo of the load stays under the scenario's own layer (its bundles, cycles, vehicles and their
 *  street-level lights), at every zoom. */
function echoUnder(m: MLMap, theme: Theme, id: string) {
  if (fxOf(theme).cyberCity.colorBy !== 'load') return;
  for (const echo of ['three:cyber-city', 'three:cyber-city-line']) if (m.getLayer(echo) && m.getLayer(id)) m.moveLayer(echo, id);
}

/** The split screen's morning twin (fx.trafficScenario.split), right under the main layer, each drawing on its side
 *  of the divider; dropped (and the main layer whole again) on a step without a split. */
const twinOf = new WeakMap<MLMap, import('../../three/traffic-sumo-layer').TrafficSumoLayer>();
const TWIN_ID = 'three:traffic-sumo-twin';
function dropTwin(m: MLMap) {
  if (m.getLayer(TWIN_ID)) m.removeLayer(TWIN_ID);
  twinOf.delete(m);
}
async function setTwin(m: MLMap, place: Place, look: TrafficLookFx, main: import('../../three/traffic-sumo-layer').TrafficSumoLayer) {
  const sp = look.split, tag = trafficTag(sp?.source);
  if (!sp || !tag) { dropTwin(m); main.setSplit(undefined); return; }
  const src = (place.sources as Record<string, { url: string; private?: boolean } | undefined>)[trafficSourceKey(tag)];
  if (!src || !sourceShown(src)) { dropTwin(m); main.setSplit(undefined); return; }
  let data;
  try { data = await scenarioOf(sp.source as TrafficSource, dataUrl(src.url)); }
  catch (e) { console.warn(`traffic: the split's ${sp.source} not loaded (${e instanceof Error ? e.message : String(e)})`); dropTwin(m); main.setSplit(undefined); return; }
  if (!m.getStyle() || !m.getLayer(main.id)) return;
  let twin = twinOf.get(m);
  const twinLook = { ...look, node: '', nodesBefore: '' };
  if (!twin) {
    const { TrafficSumoLayer } = await import('../../three/traffic-sumo-layer');
    if (twinOf.get(m) || !m.getLayer(main.id)) return;
    twin = new TrafficSumoLayer(twinLook, { id: TWIN_ID, twin: true });
    twin.setData(data);
    m.addLayer(twin, main.id);
    twinOf.set(m, twin);
  } else {
    twin.setLook(twinLook);
    if (twin.scenario !== data) twin.setData(data);
    if (!m.getLayer(TWIN_ID)) m.addLayer(twin, main.id);
  }
  // E40: the direction of each half (the morning into the city, east-north-east; the evening back to Florești), by
  // three of the corridor's nodes (traffic/nodes-pm.json: Someșului, DN1 / Avram Iancu, Taberei), a little north of the bundle.
  const arrows: [number, number][] = [[23.49824, 46.7474], [23.5346, 46.7564], [23.55353, 46.7607]];
  twin.setSplit({ side: 'before', ratio: sp.ratio, tauOffset: sp.tauOffset, arrows, bearing: 68 });
  main.setSplit({ side: 'after', ratio: sp.ratio, tauOffset: 0, arrows, bearing: 248 });
  // E40: each half is its own schematic map, drawn over the whole style (its labels would sit at the wrong place in a
  // shifted half); the next step's setTraffic puts the scenario's layer back under the labels.
  m.moveLayer(main.id); m.moveLayer(TWIN_ID);
}

/** Every scenario window a story's steps ask for (their trafficScenario.source and split.source), loaded into the
 *  shared cache before Play or an export starts, so the first frame of each step already has its data. */
export async function preloadTraffic(steps: { fx?: unknown }[], place: Place): Promise<void> {
  const tags = new Set<string>();
  for (const st of steps) {
    const ts = (st.fx as { trafficScenario?: { source?: string; split?: { source?: string } } } | undefined)?.trafficScenario;
    for (const s of [ts?.source, ts?.split?.source]) if (s && trafficTag(s as TrafficSource)) tags.add(s);
  }
  await Promise.all([...tags].map(async (s) => {
    const src = (place.sources as Record<string, { url: string; private?: boolean } | undefined>)[trafficSourceKey(trafficTag(s as TrafficSource)!)];
    if (src && sourceShown(src)) await scenarioOf(s as TrafficSource, dataUrl(src.url)).catch(() => undefined);
  }));
}
