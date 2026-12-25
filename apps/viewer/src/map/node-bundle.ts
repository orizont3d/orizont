import type { Map as MLMap } from 'maplibre-gl';
import type { LoadedScenario } from './traffic-data';
import type { TrafficLookFx } from '../core/traffic-source';
import { putGeoJson } from './geojson-source';

const SRC = 'od-node-bundle';
const HALO = 'fx:node-bundle-halo', LINE = 'fx:node-bundle';

/** The travel time index of an edge at minute k (the ribbons' rule: flow-weighted over k-2..k+2; 0 = nobody drove). */
function loadAt(e: { flow: number[]; speed: number[]; free_kmh: number }, k: number): number {
  let tw = 0, tn = 0;
  for (let j = Math.max(0, k - 2); j <= Math.min(e.flow.length - 1, k + 2); j++) {
    const v = e.speed[j] ?? 0, q = Math.max(e.flow[j] ?? 0, 1e-3);
    if (v > 0 && e.free_kmh > 0) { tw += q * (e.free_kmh / v); tn += q; }
  }
  return tn > 0 ? Math.max(1, tw / tn) : 0;
}

/** The darker shade of a hex colour (mixed towards the night ground), for the opaque halo. */
const darker = (hex: string, k = 0.35) => {
  const n = parseInt(hex.slice(1), 16), g = [0x0b, 0x0d, 0x14];
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v, i) => Math.round(v * (1 - k) + g[i] * k));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};

export function setNodeBundle(m: MLMap, data: LoadedScenario | undefined, look: TrafficLookFx, tau: number | null) {
  const node = look.node ? data?.nodes?.nodes.find((x) => x.id === look.node) : undefined;
  if (!node || !data) {
    if (m.getLayer(PAST)) m.setLayoutProperty(PAST, 'visibility', 'none');
    if (m.getLayer(LINE)) m.setLayoutProperty(LINE, 'visibility', 'none');
    if (m.getLayer(HALO)) m.setLayoutProperty(HALO, 'visibility', 'none');
    return;
  }
  const f = data.flow;
  const k = Math.min(f.n - 1, Math.max(0, Math.floor(((tau ?? f.t0 + 60 * f.step) - f.t0) / f.step)));
  setPast(m, data, look);
  // One line per street, as the corridor draws it. The two directions of an OSM way's segment are two SUMO edges,
  // paired in nodes-pm.json `opposite`; their counts are summed onto one line, all lanes in it.
  const streets = new Map<string, { n: number; e: (typeof f.edges)[number] }>();
  for (const e of f.edges) {
    const c = node.edges[e.id];
    if (!c) continue;
    const partner = data.nodes?.opposite?.[e.id];
    const key = partner && partner < e.id ? partner : e.id;
    const had = streets.get(key);
    if (had) { had.n += c; if (!e.id.startsWith('-')) had.e = e; } else streets.set(key, { n: c, e });
  }
  const most = Math.max(1, ...[...streets.values()].map((v) => v.n));
  const list = [...streets.values()];
  const smooth = smoothAlong(list.map((v) => v.e.coords as [number, number][]), list.map((v) => (100 * v.n) / most));
  const features = list.map(({ e }, i) => ({
    type: 'Feature' as const,
    properties: { share: smooth[i], load: loadAt(e, k) },
    geometry: { type: 'LineString' as const, coordinates: e.coords },
  }));
  putGeoJson(m, SRC, { type: 'FeatureCollection', features });
  const [c0, c1, c2, c3] = look.loadColors, [s1, s2, s3] = look.loadSteps;
  // The trunk in bundleColor, the thin ends darker (bundleEnd), the glow bundleGlow; without them, the load's step
  // colours as before.
  const own = !!look.bundleColor;
  const colour = own ? ['interpolate', ['linear'], ['get', 'share'], 0, look.bundleEnd || darker(look.bundleColor), 35, look.bundleColor]
    : ['step', ['get', 'load'], c0, s1, c1, s2, c2, s3, c3];
  const halo = own ? (look.bundleGlow || look.bundleColor) : ['step', ['get', 'load'], darker(c0), s1, darker(c1), s2, darker(c2), s3, darker(c3)];
  // Less exaggerated, organic. f = 100 x (share/100)^1.3 (share = 100 x the edge's vehicles / the busiest
  // edge's): 100 on the trunk, 5 at a tenth of it (README).
  const w = ['*', 100, ['^', ['/', ['get', 'share'], 100], 1.3]];
  const wide = look.bundleStyle === 'wide';
  const lineW = wide ? ['interpolate', ['linear'], ['zoom'], 10, ['max', 0.5, ['*', 0.06, w]], 15, ['max', 0.8, ['*', 0.35, w]]]
    : ['interpolate', ['linear'], ['zoom'], 10, ['max', 0.5, ['*', 0.035, w]], 15, ['max', 0.8, ['*', 0.2, w]]];
  const haloW = wide ? ['interpolate', ['linear'], ['zoom'], 10, ['*', 0.1, w], 15, ['*', 0.55, w]]
    : ['interpolate', ['linear'], ['zoom'], 10, ['*', 0.045, w], 15, ['*', 0.25, w]];
  const haloBlur = wide ? ['*', 0.06, w] : ['*', 0.02, w];
  if (!m.getLayer(LINE)) {
    m.addLayer({ id: HALO, type: 'line', source: SRC, layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': halo as never, 'line-blur': haloBlur as never, 'line-width': haloW as never } });
    m.addLayer({ id: LINE, type: 'line', source: SRC, layout: { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': ['get', 'share'] as never },
      paint: { 'line-color': colour as never, 'line-width': lineW as never } });
  } else {
    m.setPaintProperty(LINE, 'line-color', colour as never); m.setPaintProperty(HALO, 'line-color', halo as never);
    m.setPaintProperty(LINE, 'line-width', lineW as never); m.setPaintProperty(HALO, 'line-width', haloW as never); m.setPaintProperty(HALO, 'line-blur', haloBlur as never);
  }
  m.setLayoutProperty(LINE, 'visibility', 'visible'); m.setLayoutProperty(HALO, 'visibility', 'visible');
  // Under the node marks (rings, cursor, pill), over the map.
  for (const id of [HALO, LINE]) if (m.getLayer('fx:story-tnode')) m.moveLayer(id, 'fx:story-tnode');
}

// ---- the bundles clicked before, faded ----

const PAST_SRC = 'od-node-bundle-past', PAST = 'fx:node-bundle-past';

/** One line per street of a node, its share of the node's busiest street (the same aggregation as the lit bundle). */
function streetsOf(data: LoadedScenario, node: { edges: Record<string, number> }) {
  const f = data.flow, streets = new Map<string, { n: number; coords: [number, number][] }>();
  for (const e of f.edges) {
    const c = node.edges[e.id];
    if (!c) continue;
    const partner = data.nodes?.opposite?.[e.id];
    const key = partner && partner < e.id ? partner : e.id;
    const had = streets.get(key);
    if (had) had.n += c; else streets.set(key, { n: c, coords: e.coords as [number, number][] });
  }
  const most = Math.max(1, ...[...streets.values()].map((v) => v.n));
  return [...streets.values()].map((v) => ({ share: (100 * v.n) / most, coords: v.coords }));
}

function setPast(m: MLMap, data: LoadedScenario, look: TrafficLookFx) {
  const ids = (look.nodesBefore || '').split(',').map((x) => x.trim()).filter(Boolean);
  const nodes = ids.map((id) => data.nodes?.nodes.find((x) => x.id === id)).filter(Boolean) as { edges: Record<string, number> }[];
  const features = nodes.flatMap((n) => streetsOf(data, n)).map((s) => ({ type: 'Feature' as const, properties: { share: s.share }, geometry: { type: 'LineString' as const, coordinates: s.coords } }));
  putGeoJson(m, PAST_SRC, { type: 'FeatureCollection', features });
  const w = ['*', 100, ['^', ['/', ['get', 'share'], 100], 1.3]];
  if (!m.getLayer(PAST)) m.addLayer({ id: PAST, type: 'line', source: PAST_SRC, layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': look.bundlePast || '#3b2f45', 'line-width': ['interpolate', ['linear'], ['zoom'], 10, ['max', 0.4, ['*', 0.05, w]], 15, ['max', 0.6, ['*', 0.3, w]]] as never } });
  else m.setPaintProperty(PAST, 'line-color', look.bundlePast || '#3b2f45');
  m.setLayoutProperty(PAST, 'visibility', features.length ? 'visible' : 'none');
  if (m.getLayer(HALO)) m.moveLayer(PAST, HALO);
}

/** The width flows along the street, no steps between neighbouring segments. Each segment's share is averaged a few
 *  times with the segments that CONTINUE it (sharing an end, turning less than 35 degrees), never with the side
 *  streets, so the trunk stays a trunk and the branches stay thin. */
export function smoothAlong(lines: [number, number][][], share: number[], rounds = 4): number[] {
  const key = (p: [number, number]) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`;
  const dir = (a: [number, number], b: [number, number]) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; return [dx / L, dy / L]; };
  const ends = new Map<string, { i: number; d: number[] }[]>();
  const at = (k: string) => { let v = ends.get(k); if (!v) { v = []; ends.set(k, v); } return v; };
  lines.forEach((c, i) => {
    if (c.length < 2) return;
    const n = c.length;
    at(key(c[0])).push({ i, d: dir(c[1], c[0]) });
    at(key(c[n - 1])).push({ i, d: dir(c[n - 2], c[n - 1]) });
  });
  const nb: number[][] = lines.map(() => []);
  for (const joint of ends.values()) for (const p of joint) for (const q of joint) {
    if (p.i === q.i) continue;
    // continuing: the two leave the joint in nearly opposite directions (a turn under 35 degrees)
    if (-(p.d[0] * q.d[0] + p.d[1] * q.d[1]) > 0.82) nb[p.i].push(q.i);
  }
  let s = share.slice();
  for (let r = 0; r < rounds; r++) s = s.map((v, i) => (2 * v + nb[i].reduce((t, j) => t + s[j], 0)) / (2 + nb[i].length));
  return s;
}
