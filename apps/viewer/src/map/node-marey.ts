// The Marey diagram of the node, a window beside it on the map (`fx.nodeMarey`). Built from the SUMO scenario the
// corridor already loaded (map/traffic-data.ts scenarioOf, the same promise) and the scenario's edges
// (edges-<tag>.json beside it): the approach street chained through the node, the cars along it, the worst ten minutes
// chosen by the data (core/node-hud.ts). In the Three layers' chain, so an export waits for it like for the ribbons. A
// SCENARIO, NOT A MEASUREMENT, and the window says so.
import type { Map as MLMap } from 'maplibre-gl';
import { dataUrl, sourceShown } from '@orizont3d/data/data';
import type { Place, Theme } from '../core/types';
import { clockText } from '../core/marey';
import { corridorOf, corridorRuns, mareyWords, nodeMarey, worstWindow, type EdgeLine, type NodeMarey } from '../core/node-hud';
import { trafficSourceKey, trafficTag, type TrafficSource } from '../core/traffic-source';
import { scenarioOf } from './traffic-data';
import { mareyImage } from './node-hud-draw';

export const NODE_MAREY_LAYER = 'fx:node-marey';
const SOURCE = 'fx:node-marey';

export interface NodeMareyLook {
  enabled: boolean;
  /** the node's id in nodes-<tag>.json (n7) */
  node: string;
  /** the scenario window ('sumo-pm') */
  source: string;
  /** the cross street's name on the node's guide line, the street's own name in the title */
  street: Record<'en' | 'ro', string>; cross: Record<'en' | 'ro', string>;
  /** which side of the node the window stands on, and its gap from the node (css px) */
  side: 'left' | 'right'; gap: number;
}
export const nodeMareyOf = (theme: Theme): NodeMareyLook | null => {
  const v = (theme.fx as { nodeMarey?: Partial<NodeMareyLook> } | undefined)?.nodeMarey;
  return v?.enabled && v.node && v.street && v.cross ? { source: 'sumo-pm', side: 'right', gap: 36, ...v } as NodeMareyLook : null;
};

const built = new Map<string, Promise<{ m: NodeMarey; at: [number, number] } | null>>();
/** The diagram's text alternative of the last one drawn, per map (for the step's description). */
export const nodeMareyAlt = new WeakMap<MLMap, string>();

async function build(place: Place, look: NodeMareyLook): Promise<{ m: NodeMarey; at: [number, number] } | null> {
  const tag = trafficTag(look.source as TrafficSource);
  const src = tag ? (place.sources as Record<string, { url: string; private?: boolean } | undefined>)[trafficSourceKey(tag)] : undefined;
  if (!tag || !src || !sourceShown(src)) return null;
  const url = dataUrl(src.url);
  const data = await scenarioOf(look.source as TrafficSource, url);
  const node = data.nodes?.nodes.find((n) => n.id === look.node);
  if (!node) return null;
  const fc = await fetch(new URL(`edges-${tag}.geojson`, new URL(url, location.href)).href).then((r) => (r.ok ? r.json() : null)).catch(() => null) as
    { features: { geometry: { type: string; coordinates: [number, number][] }; properties: { id: string; name?: string } }[] } | null;
  if (!fc) return null;
  const edges: EdgeLine[] = fc.features.filter((f) => f.geometry?.type === 'LineString').map((f) => ({ id: f.properties.id, name: f.properties.name ?? '', coords: f.geometry.coordinates }));
  const approach = (node as { approach_edge?: string }).approach_edge;
  if (!approach) return null;
  const { lon0, lat0, tracks } = data.tracks;
  const c = corridorOf(edges, approach, node.at, lon0, lat0);
  if (!c) return null;
  const runs = corridorRuns(tracks, c);
  const start = data.manifest.window_s?.[0] ?? 0;
  // 2.5 minutes, so each car's stop reads (fewer lines); still the slowest slice, chosen by the data
  const win = worstWindow(runs, c.nodeAt, start, 150);
  if (!win) return null;
  // the street's free speed: the scenario's own calibration (UTCN's adopted speed), else none (gray lines)
  const speeds = (data.manifest as { calibration?: { speeds_km_h?: Record<string, number> } }).calibration?.speeds_km_h ?? {};
  const free = node.approach_name && typeof speeds[node.approach_name] === 'number' ? speeds[node.approach_name] : null;
  const m = nodeMarey(runs, c.nodeAt, win, free);
  return m ? { m, at: node.at } : null;
}

/** The window on the step that asks for it; taken away on every other step. */
export async function setNodeMarey(m: MLMap, place: Place, theme: Theme, lang: 'en' | 'ro' = typeof document !== 'undefined' && document.documentElement.lang === 'ro' ? 'ro' : 'en') {
  const look = nodeMareyOf(theme);
  if (!look) { if (m.getLayer(NODE_MAREY_LAYER)) m.removeLayer(NODE_MAREY_LAYER); if (m.getSource(SOURCE)) m.removeSource(SOURCE); return; }
  const key = `${place.id}|${look.source}|${look.node}`;
  let p = built.get(key);
  if (!p) { p = build(place, look).catch((e) => { console.warn(`node marey: not drawn (${e instanceof Error ? e.message : String(e)})`); return null; }); built.set(key, p); }
  const res = await p;
  if (!res || !m.getStyle()) return;
  const words = mareyWords(res.m, look.street[lang], look.cross[lang], lang);
  nodeMareyAlt.set(m, words.alt);
  const img = `od-node-marey-${look.node}-${lang}`;
  if (!m.hasImage(img)) m.addImage(img, mareyImage(res.m, words, look.cross[lang], clockText), { pixelRatio: 2 });
  const data = { type: 'FeatureCollection' as const, features: [{ type: 'Feature' as const, properties: {}, geometry: { type: 'Point' as const, coordinates: res.at } }] };
  const s = m.getSource(SOURCE) as { setData?: (d: unknown) => void } | undefined;
  if (s?.setData) s.setData(data); else m.addSource(SOURCE, { type: 'geojson', data });
  const layout = { 'icon-image': img, 'icon-anchor': look.side === 'right' ? 'left' : 'right', 'icon-offset': [look.side === 'right' ? look.gap : -look.gap, 0], 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-pitch-alignment': 'viewport', 'icon-rotation-alignment': 'viewport' } as const;
  if (!m.getLayer(NODE_MAREY_LAYER)) m.addLayer({ id: NODE_MAREY_LAYER, type: 'symbol', source: SOURCE, layout: layout as never, paint: { 'icon-opacity': 1 } });
  else for (const [k, v] of Object.entries(layout)) m.setLayoutProperty(NODE_MAREY_LAYER, k as never, v as never);
}
