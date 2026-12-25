// The map's side of core/line-focus.ts, on the transport module's layers.
// The stops lit: each dot wider, its ring thicker and warm, its middle lit, back to its own look after.
// One mode forward: its lines wider and their glow stronger, the other modes' lines, casings and glows dimmed.
// Each layer's own values are read when the focus starts (and again if someone else wrote one since, a rebuilt
// layer), and put back when it ends.
import type { Map as MLMap } from 'maplibre-gl';
import { dataUrl } from '@orizont3d/data/data';
import type { Place } from '../core/types';
import { firstLabel, firstRoad } from './streets';
import { focusNow, onFocus, type FocusNow } from '../core/line-focus';
import { scaleOpacity } from '../core/opacity-scale';
import { dumpLayers } from './layer-dump';
import { unitShares } from '../core/race-morph';
import type { Manifest } from '@orizont3d/data/manifest';

const STOPS = 'od:transport-statii', LINES = 'od:transport', HALO = 'od:transport-halo', CASING = 'od:transport-casing';
const WARM = '#ffd98a';
/** How far one mode comes forward at k = 1: its lines 1.8 times as wide (2 read too thick
 *  on the slopes in perspective), its glow 2.4 times as wide and as bright as it goes, the other modes at about 0.25. */
const WIDER = 0.8, GLOW_WIDER = 1.4, DIM = 0.74;
/** The mode's colour at k = 1: the trolleybus green brighter and more saturated, its glow warmer. */
const BASE = '#3fb950', LIT = '#5cf06a', GLOW_LIT = '#b8f25e';

const kept = new WeakMap<MLMap, Map<string, { own: unknown; wrote: string }>>();
function own(m: MLMap, id: string, prop: string): unknown {
  const all = kept.get(m) ?? new Map<string, { own: unknown; wrote: string }>();
  kept.set(m, all);
  const key = `${id}|${prop}`, now = m.getPaintProperty(id, prop as never), was = all.get(key);
  if (!was || was.wrote !== JSON.stringify(now ?? null)) { all.set(key, { own: now, wrote: JSON.stringify(now ?? null) }); return now; }
  return was.own;
}
function put(m: MLMap, id: string, prop: string, value: unknown) {
  try { m.setPaintProperty(id, prop as never, value as never); } catch { return; }
  const e = kept.get(m)?.get(`${id}|${prop}`);
  if (e) e.wrote = JSON.stringify(m.getPaintProperty(id, prop as never) ?? null);
}
function back(m: MLMap) {
  const all = kept.get(m);
  if (!all) return;
  for (const [key, v] of all) { const [id, prop] = key.split('|'); if (m.getLayer(id)) try { m.setPaintProperty(id, prop as never, v.own as never); } catch { /* gone */ } }
  kept.delete(m);
}

/** A value of one mode's lines times `a`, the others' times `b` (a zoom curve keeps its zoom on top). */
export function byMode(v: unknown, mode: string, a: number, b: number): unknown {
  const pick = (x: unknown) => ['case', ['==', ['get', 'mode'], mode], scaleOpacity(x, a), scaleOpacity(x, b)];
  if (Array.isArray(v) && (v[0] === 'interpolate' || v[0] === 'step') && JSON.stringify(v).includes('["zoom"]')) {
    const out = [...v], first = v[0] === 'interpolate' ? 4 : 2;
    for (let i = first; i < out.length; i += 2) out[i] = pick(out[i]);
    return out;
  }
  return pick(v ?? 1);
}
const mixHex = (a: string, b: string, t: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const x = p(a), y = p(b);
  return `#${x.map((c, i) => Math.round(c + (y[i] - c) * t).toString(16).padStart(2, '0')).join('')}`;
};

const F_GLOW = 'fx:focus-glow', F_CASING = 'fx:focus-casing', F_CORE = 'fx:focus-core';
const FORWARD = [F_GLOW, F_CASING, F_CORE];
const curve = (a: number, b: number) => ['interpolate', ['linear'], ['zoom'], 10, a, 15, b];
/** The mode's own three layers over the network, at weight k (made on first use, above the transit lines). */
function forward(m: MLMap, mode: string, k: number) {
  const base = m.getLayer(LINES) as unknown as { source: string; sourceLayer?: string; 'source-layer'?: string };
  if (!m.getLayer(F_CORE)) {
    const order = m.getLayersOrder(), above = order[order.indexOf(LINES) + 1];
    const common = { source: base.source, 'source-layer': base.sourceLayer ?? base['source-layer'] ?? 'lines', layout: { 'line-cap': 'round', 'line-join': 'round' } };
    m.addLayer({ id: F_GLOW, type: 'line', ...common, paint: { 'line-color': GLOW_LIT, 'line-width': curve(3 * (1 + GLOW_WIDER), 9 * (1 + GLOW_WIDER)), 'line-blur': curve(4, 10), 'line-opacity': 0 } } as never, above);
    m.addLayer({ id: F_CASING, type: 'line', ...common, paint: { 'line-color': (m.getPaintProperty(CASING, 'line-color') as string) ?? '#040e14', 'line-width': curve(2.2 * (1 + WIDER), 5 * (1 + WIDER)), 'line-opacity': 0 } } as never, above);
    m.addLayer({ id: F_CORE, type: 'line', ...common, paint: { 'line-color': LIT, 'line-width': curve(1 + WIDER, 3 * (1 + WIDER)), 'line-opacity': 0 } } as never, above);
  }
  for (const id of FORWARD) {
    m.setFilter(id, ['==', ['get', 'mode'], mode]);
    m.setLayoutProperty(id, 'visibility', k > 0 ? 'visible' : 'none');
  }
  m.setPaintProperty(F_GLOW, 'line-opacity', 0.6 * k);
  m.setPaintProperty(F_GLOW, 'line-color', mixHex(BASE, GLOW_LIT, k));
  m.setPaintProperty(F_CASING, 'line-opacity', 0.85 * k);
  m.setPaintProperty(F_CORE, 'line-opacity', 0.95 * k);
  m.setPaintProperty(F_CORE, 'line-color', mixHex(BASE, LIT, k));
}

const CELL = 'fx:hectare-cell';
/** One hectare outlined, its line's opacity a number (nothing reloads); the layer made on first use. */
function outlineCell(m: MLMap, f: FocusNow | null) {
  const k = f?.cell ?? 0;
  if (k <= 0) { for (const id of [CELL, `${CELL}-glow`]) if (m.getLayer(id)) m.setPaintProperty(id, 'line-opacity', 0); return; }
  if (!m.getSource(CELL)) m.addSource(CELL, { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[...f!.ring!, f!.ring![0]]] } } });
  // 3 px of white with a soft glow under it (the other cells dimmed meanwhile, map/hectare-rise.ts).
  if (!m.getLayer(`${CELL}-glow`)) m.addLayer({ id: `${CELL}-glow`, type: 'line', source: CELL, layout: { 'line-join': 'miter' }, paint: { 'line-color': '#f4fbff', 'line-width': 12, 'line-blur': 8, 'line-opacity': 0 } });
  if (!m.getLayer(CELL)) m.addLayer({ id: CELL, type: 'line', source: CELL, layout: { 'line-join': 'miter' }, paint: { 'line-color': '#ffffff', 'line-width': 3, 'line-opacity': 0 } });
  m.setPaintProperty(`${CELL}-glow`, 'line-opacity', 0.55 * k);
  m.setPaintProperty(CELL, 'line-opacity', k);
}

const AREA = 'fx:spot-area';
/** A neighbourhood in the spot: the world outside it dimmed (one fill with the area as a hole), its
 *  outline white with a soft glow; plain numbers on each frame, the layers made on first use. */
function spotArea(m: MLMap, f: FocusNow | null) {
  const k = f?.area ?? 0;
  const ids = [`${AREA}-dim`, `${AREA}-hatch`, `${AREA}-glow`, AREA];
  if (k <= 0) { for (const id of ids) { const l = m.getLayer(id); if (l) m.setPaintProperty(id, l.type === 'fill' ? 'fill-opacity' : 'line-opacity', 0); } return; }
  if (!m.getSource(AREA)) {
    const ring = [...f!.areaRing!, f!.areaRing![0]];
    m.addSource(AREA, { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]], ring.slice().reverse()] } } });
    m.addSource(`${AREA}-line`, { type: 'geojson', lineMetrics: true, data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: ring } } });
    m.addLayer({ id: `${AREA}-dim`, type: 'fill', source: AREA, paint: { 'fill-color': '#000000', 'fill-opacity': 0 } });
    m.addLayer({ id: `${AREA}-glow`, type: 'line', source: `${AREA}-line`, layout: { 'line-join': 'round' }, paint: { 'line-gradient': ['step', ['line-progress'], '#f4fbff', 1, '#f4fbff'] as never, 'line-width': 14, 'line-blur': 10, 'line-opacity': 0 } });
    m.addLayer({ id: AREA, type: 'line', source: `${AREA}-line`, layout: { 'line-join': 'round' }, paint: { 'line-gradient': ['step', ['line-progress'], '#ffffff', 1, '#ffffff'] as never, 'line-width': 2.5, 'line-opacity': 0 } });
  }
  m.setPaintProperty(`${AREA}-dim`, 'fill-opacity', (f!.areaDim ?? 0.35) * k);
  // The area's cells after 2000 hatched in white; the filter set once.
  const growth = m.getLayer('od:crestere') as unknown as { source?: string } | undefined;
  if (f!.areaHatch && growth?.source && !m.getLayer(`${AREA}-hatch`)) {
    m.addLayer({ id: `${AREA}-hatch`, type: 'fill', source: growth.source, 'source-layer': 'growth',
      filter: ['all', ['>', ['get', 'epoch'], 2000], ['within', { type: 'Polygon', coordinates: [[...f!.areaRing!, f!.areaRing![0]]] }]] as never,
      paint: { 'fill-pattern': 'hatch:f4fbff', 'fill-opacity': 0 } }, AREA);
  }
  if (m.getLayer(`${AREA}-hatch`)) m.setPaintProperty(`${AREA}-hatch`, 'fill-opacity', f!.areaHatch ? 0.8 * k : 0);
  m.setPaintProperty(`${AREA}-glow`, 'line-opacity', 0.5 * k);
  m.setPaintProperty(AREA, 'line-opacity', 0.95 * k);
  // The outline drawn along the boundary over its first second, the glow with it: a plain number pair on each frame.
  // (MapLibre 6 has no line-trim-offset: a line-gradient on the line's progress, white to `draw`, clear after; a
  // colour ramp, not a feature-reading value, so nothing reloads.)
  const draw = Math.round((f!.areaDraw ?? 1) * 100) / 100;
  for (const [id, col] of [[AREA, '#ffffff'], [`${AREA}-glow`, '#f4fbff']] as const) {
    m.setPaintProperty(id, 'line-gradient', (draw >= 1 ? ['step', ['line-progress'], col, 1, col] : ['step', ['line-progress'], col, Math.max(0.0001, draw), 'rgba(255,255,255,0)']) as never);
  }
}

const OUTLINE = 'fx:unit-outline', OUTLINES = 8, SHARES = 'fx:unit-shares';
/** The units' shares (the card's comparison) from the place's manifest, fetched once. */
let shares: { place: string; map: Map<string, string> } | null = null;
let sharesAsked = '';
function sharesOf(m: MLMap): Map<string, string> | null {
  const id = ringPlace?.id;
  if (!id) return null;
  if (shares?.place === id) return shares.map;
  if (sharesAsked !== id) {
    sharesAsked = id;
    void fetch(dataUrl(`data/${id}/manifest.json`)).then((r) => (r.ok ? r.json() as Promise<Manifest> : null)).catch(() => null)
      .then((man) => { shares = { place: id, map: unitShares(man) }; const f = focusNow(); if (f && m.getStyle()) applyFocus(m, f); });
  }
  return null;
}
/** The shares written under the outlined units' names: plain features (text, weight, bright), set when they change. */
function drawShares(m: MLMap, f: FocusNow | null) {
  const on = (f?.outlines ?? []).filter((o) => o.label && (o.note || o.name));
  const map = on.some((o) => !o.note || o.note.includes('{shares}')) ? sharesOf(m) : null;
  // A note may carry the unit's two shares (`{shares}`, from the manifest as the card); none known, no note.
  const text = (o: (typeof on)[number]) => (o.note ? (o.note.includes('{shares}') ? (map?.get(o.name!) ? o.note.replace('{shares}', map.get(o.name!)!) : undefined) : o.note) : map?.get(o.name!));
  const feats = on.filter((o) => text(o)).map((o) => ({ type: 'Feature' as const, properties: { t: text(o)!, n: o.note ? 1 : 0, o: Math.round(o.o * 20) / 20, b: o.newest ? 1 : 0, c: o.note ? '#f4fbff' : o.colour ?? '#f4fbff' }, geometry: { type: 'Point' as const, coordinates: o.label! } }));
  const data = { type: 'FeatureCollection' as const, features: feats };
  const key = JSON.stringify(feats.map((x) => [x.properties, x.geometry.coordinates]));
  const src = m.getSource(SHARES) as unknown as { setData?: (d: unknown) => void; _key?: string } | undefined;
  if (!src) {
    if (!feats.length) return;
    m.addSource(SHARES, { type: 'geojson', data: data as never });
    (m.getSource(SHARES) as unknown as { _key?: string })._key = key;
    m.addLayer({ id: SHARES, type: 'symbol', source: SHARES, layout: {
      'text-field': ['get', 't'], 'text-font': ['Noto Sans Bold'], 'text-size': ['case', ['==', ['get', 'n'], 1], 17, 15], 'text-offset': ['case', ['==', ['get', 'n'], 1], ['literal', [0, 0]], ['literal', [0, 1.5]]], 'text-anchor': ['case', ['==', ['get', 'n'], 1], 'center', 'top'],
      'text-max-width': 16, 'text-line-height': 1.3, 'text-allow-overlap': true, 'text-ignore-placement': true,
    }, paint: { 'text-color': ['get', 'c'], 'text-halo-color': '#05070c', 'text-halo-width': ['case', ['==', ['get', 'n'], 1], 3, 2], 'text-halo-blur': 0.5, 'text-opacity': ['*', ['get', 'o'], ['case', ['==', ['get', 'b'], 1], 1, 0.8]] } });
  } else if (src._key !== key) { src.setData?.(data); src._key = key; }
}
/** The neighbourhoods outlined one after another. The units are approximations (OSM
 *  place points), so a soft edge: a wide blurred glow and a blurred line, never a sharp boundary; the newest brighter,
 *  drawn along over DRAW_AREA. Plain numbers and a colour ramp on each frame; the sources' data set when a ring
 *  changes (a few frames per clip), the layers made on first use. */
function drawOutlines(m: MLMap, f: FocusNow | null) {
  const all = f?.outlines ?? [];
  for (let i = 0; i < OUTLINES; i++) {
    const o = all[i], id = `${OUTLINE}-${i}`;
    if (!o || !o.ring) { for (const l of [id, `${id}-glow`]) if (m.getLayer(l)) m.setPaintProperty(l, 'line-opacity', 0); continue; }
    const ring = [...o.ring, o.ring[0]], data = { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: ring } } as const;
    const key = JSON.stringify(o.ring);
    const src = m.getSource(id) as unknown as { setData?: (d: unknown) => void; _key?: string } | undefined;
    if (!src) {
      m.addSource(id, { type: 'geojson', lineMetrics: true, data: data as never });
      (m.getSource(id) as unknown as { _key?: string })._key = key;
      const before = firstLabel(m);
      m.addLayer({ id: `${id}-glow`, type: 'line', source: id, layout: { 'line-join': 'round' }, paint: { 'line-gradient': ['step', ['line-progress'], '#f4fbff', 1, '#f4fbff'] as never, 'line-width': 16, 'line-blur': 12, 'line-opacity': 0 } }, before);
      m.addLayer({ id, type: 'line', source: id, layout: { 'line-join': 'round' }, paint: { 'line-gradient': ['step', ['line-progress'], '#ffffff', 1, '#ffffff'] as never, 'line-width': 3, 'line-blur': 2, 'line-opacity': 0 } }, before);
    } else if (src._key !== key) { src.setData?.(data); src._key = key; }
    const col = o.colour ?? '#f4fbff', draw = Math.round(o.draw * 50) / 50, w = Math.round(o.o * 50) / 50;
    for (const l of [id, `${id}-glow`]) m.setPaintProperty(l, 'line-gradient', (draw >= 1 ? ['step', ['line-progress'], col, 1, col] : ['step', ['line-progress'], col, Math.max(0.0001, draw), 'rgba(255,255,255,0)']) as never);
    // The labelled units (the card's rows) clearly outlined from the card's first frame.
    m.setPaintProperty(`${id}-glow`, 'line-opacity', (o.newest ? 0.55 : o.label ? 0.4 : 0.3) * w);
    m.setPaintProperty(id, 'line-opacity', (o.newest ? 0.95 : o.label ? 0.7 : 0.5) * w);
  }
  drawShares(m, f);
}

const RINGS = 'fx:growth-ring';
/** The three rings' colours (palette 'a': cold blue-grey, a dull mauve, the terracotta), their fills and outlines. */
export const RING_COLOURS = ['#3e4a68', '#8a6f8c', '#c4523b'];
const RING_CLASS = ['before_1975', 'to_2000', 'to_2020'];
let ringPlace: Place | null = null;
/** The built-up area at three moments as three nested fills (the newest under the
 *  older, so each ring shows round the one before), their outlines drawn along over FADE_RING; plain numbers and a
 *  colour ramp on each frame, the layers made once (the pipeline's growth-rings and growth-rings-lines). */
function drawRings(m: MLMap, f: FocusNow | null) {
  const r = f?.rings, srcs = ringPlace?.sources;
  if (!r) { for (let j = 0; j < 3; j++) for (const id of [`${RINGS}-${j}`, `${RINGS}-line-${j}`]) if (m.getLayer(id)) m.setPaintProperty(id, id.includes('-line-') ? 'line-opacity' : 'fill-opacity', 0); return; }
  if (!srcs?.['growth-rings'] || !srcs['growth-rings-lines']) return;
  if (!m.getSource(RINGS)) {
    m.addSource(RINGS, { type: 'geojson', data: dataUrl(srcs['growth-rings'].url) });
    m.addSource(`${RINGS}-lines`, { type: 'geojson', data: dataUrl(srcs['growth-rings-lines'].url), lineMetrics: true });
    const before = firstLabel(m);
    // The newest ring first (underneath), so the older ones lie over it and each newer one shows round them.
    // The fills under the streets, so the streets stay the same while a ring comes or goes.
    const under = firstRoad(m);
    for (const j of [2, 1, 0]) m.addLayer({ id: `${RINGS}-${j}`, type: 'fill', source: RINGS, filter: ['==', ['get', 'class'], RING_CLASS[j]], paint: { 'fill-color': RING_COLOURS[j], 'fill-opacity': 0 } }, under);
    for (const j of [2, 1, 0]) m.addLayer({ id: `${RINGS}-line-${j}`, type: 'line', source: `${RINGS}-lines`, filter: ['==', ['get', 'class'], RING_CLASS[j]], layout: { 'line-join': 'round' }, paint: { 'line-width': 1.4, 'line-opacity': 0, 'line-gradient': ['step', ['line-progress'], '#e6edf3', 1, '#e6edf3'] as never } }, before);
  }
  for (let j = 0; j < 3; j++) {
    m.setPaintProperty(`${RINGS}-${j}`, 'fill-opacity', 0.82 * r.o[j]);
    m.setPaintProperty(`${RINGS}-line-${j}`, 'line-opacity', r.lines === false ? 0 : 0.7 * r.o[j]);
    const d = Math.round(r.d[j] * 50) / 50;
    m.setPaintProperty(`${RINGS}-line-${j}`, 'line-gradient', (d >= 1 ? ['step', ['line-progress'], '#e6edf3', 1, '#e6edf3'] : ['step', ['line-progress'], '#e6edf3', Math.max(0.0001, d), 'rgba(230,237,243,0)']) as never);
  }
}

const REACH = 'fx:reach';
/** A circle of `r` m round a point, 48 sides, in degrees (a straight line on the ground, as the table measures). */
function disc(c: [number, number], r: number): [number, number][] {
  const kx = 111320 * Math.cos((c[1] * Math.PI) / 180), ky = 110540, out: [number, number][] = [];
  for (let i = 0; i <= 48; i++) { const a = (i / 48) * 2 * Math.PI; out.push([c[0] + (r * Math.cos(a)) / kx, c[1] + (r * Math.sin(a)) / ky]); }
  return out;
}
const lerp2 = (a: [number, number], b: [number, number], t: number): [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** The stops with their 300 m circles, the new hectares beyond them lit in their
 *  epoch's colour with a halo that fades, the dashed line up the slope and its numbers. Fills under the streets (the
 *  streets the same), lines and points over them, under the labels; paint plain numbers on each frame, the data set
 *  when the geometry changes. */
function drawReach(m: MLMap, f: FocusNow | null) {
  const r = f?.reach;
  const ids = { disc: `${REACH}-disc`, discLine: `${REACH}-disc-line`, stops: `${REACH}-stops`, far: `${REACH}-far`, farGlow: `${REACH}-far-glow`, line: `${REACH}-line`, lineCase: `${REACH}-line-case`, text: `${REACH}-text` };
  if (!r) { if (m.getLayer(ids.disc)) for (const [id, prop] of [[ids.disc, 'fill-opacity'], [ids.discLine, 'line-opacity'], [ids.stops, 'circle-opacity'], [ids.stops, 'circle-stroke-opacity'], [ids.far, 'fill-opacity'], [ids.farGlow, 'line-opacity'], [ids.line, 'line-opacity'], [ids.lineCase, 'line-opacity'], [ids.text, 'text-opacity']] as const) m.setPaintProperty(id, prop, 0); return; }
  const fc = (features: unknown[]) => ({ type: 'FeatureCollection', features }) as never;
  const discs = fc(r.stops.map((c) => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [disc(c, r.radius)] } })));
  const points = fc(r.stops.map((c) => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: c } })));
  const cells = fc(r.far.map((q, j) => ({ type: 'Feature', properties: { o: (r.cells[j]?.o ?? 1) * r.o, h: r.cells[j]?.h ?? 0 }, geometry: { type: 'Polygon', coordinates: [[...q, q[0]]] } })));
  const set = (id: string, data: never, key: string) => {
    const src = m.getSource(id) as unknown as { setData?: (d: unknown) => void; _key?: string } | undefined;
    if (!src) { m.addSource(id, { type: 'geojson', data }); (m.getSource(id) as unknown as { _key?: string })._key = key; return true; }
    if (src._key !== key) { src.setData?.(data); src._key = key; }
    return false;
  };
  const geoKey = JSON.stringify([r.stops, r.radius, r.far.length, r.far[0]]);
  const fresh = set(ids.disc, discs, geoKey);
  set(ids.stops, points, geoKey);
  // Each hectare's weight and halo ride on its feature (a few hundred bytes a frame while they come in).
  set(ids.far, cells, `${geoKey}|${r.o}|${JSON.stringify(r.cells)}`);
  const l = r.line, end = l ? lerp2(l.from, l.to, Math.max(0.001, l.draw)) : null;
  set(ids.line, fc(l ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [l.from, end] } }] : []), JSON.stringify([l?.from, end]));
  set(ids.text, fc(l?.text ? [{ type: 'Feature', properties: { t: l.text }, geometry: { type: 'Point', coordinates: l.to } }] : []), JSON.stringify([l?.to, l?.text]));
  if (fresh) {
    const before = firstLabel(m), under = firstRoad(m);
    m.addLayer({ id: ids.disc, type: 'fill', source: ids.disc, paint: { 'fill-color': '#6fd3ff', 'fill-opacity': 0 } }, under);
    m.addLayer({ id: ids.far, type: 'fill', source: ids.far, paint: { 'fill-color': r.colour, 'fill-opacity': 0 } }, under);
    m.addLayer({ id: ids.farGlow, type: 'line', source: ids.far, layout: { 'line-join': 'round' }, paint: { 'line-color': r.colour, 'line-width': 9, 'line-blur': 7, 'line-opacity': 0 } }, before);
    m.addLayer({ id: ids.discLine, type: 'line', source: ids.disc, layout: { 'line-join': 'round' }, paint: { 'line-color': '#9be7ff', 'line-width': 1.6, 'line-dasharray': [2, 1.6], 'line-opacity': 0 } }, before);
    m.addLayer({ id: ids.stops, type: 'circle', source: ids.stops, paint: { 'circle-radius': 5, 'circle-color': '#e9fbff', 'circle-stroke-color': '#05070c', 'circle-stroke-width': 1.5, 'circle-opacity': 0, 'circle-stroke-opacity': 0, 'circle-pitch-alignment': 'viewport' } }, before);
    m.addLayer({ id: ids.lineCase, type: 'line', source: ids.line, layout: { 'line-cap': 'round' }, paint: { 'line-color': '#05070c', 'line-width': 5, 'line-opacity': 0 } }, before);
    m.addLayer({ id: ids.line, type: 'line', source: ids.line, layout: { 'line-cap': 'butt' }, paint: { 'line-color': '#ffffff', 'line-width': 3, 'line-dasharray': [1.6, 1.2], 'line-opacity': 0 } }, before);
    m.addLayer({ id: ids.text, type: 'symbol', source: ids.text, layout: { 'text-field': ['get', 't'], 'text-font': ['Noto Sans Bold'], 'text-size': 17, 'text-anchor': 'bottom', 'text-offset': [0, -0.8], 'text-max-width': 14, 'text-allow-overlap': true, 'text-ignore-placement': true }, paint: { 'text-color': '#ffffff', 'text-halo-color': '#05070c', 'text-halo-width': 3, 'text-halo-blur': 0.5, 'text-opacity': 0 } });
  }
  const o = r.o, lit = mixHex(r.colour, '#ffd9b8', 0.55);
  m.setPaintProperty(ids.disc, 'fill-opacity', 0.1 * o);
  m.setPaintProperty(ids.discLine, 'line-opacity', 0.85 * o);
  m.setPaintProperty(ids.stops, 'circle-opacity', o);
  m.setPaintProperty(ids.stops, 'circle-stroke-opacity', o);
  // The paint reads each hectare's own weight and halo (constant expressions: only the data changes).
  m.setPaintProperty(ids.far, 'fill-color', ['interpolate', ['linear'], ['get', 'h'], 0, r.colour, 1, lit] as never);
  m.setPaintProperty(ids.far, 'fill-opacity', ['*', 0.92, ['get', 'o']] as never);
  m.setPaintProperty(ids.farGlow, 'line-color', ['interpolate', ['linear'], ['get', 'h'], 0, r.colour, 1, lit] as never);
  m.setPaintProperty(ids.farGlow, 'line-opacity', ['*', ['get', 'o'], ['+', 0.2, ['*', 0.6, ['get', 'h']]]] as never);
  m.setPaintProperty(ids.line, 'line-opacity', l ? o : 0);
  m.setPaintProperty(ids.lineCase, 'line-opacity', l ? 0.6 * o : 0);
  m.setPaintProperty(ids.text, 'text-opacity', l ? l.textO * o : 0);
}

export function applyFocus(m: MLMap, f: FocusNow | null) {
  if (!m.getStyle()) return;
  drawReach(m, f);
  drawRings(m, f);
  outlineCell(m, f);
  spotArea(m, f);
  drawOutlines(m, f);
  if (!m.getLayer(LINES)) return;
  if (!f) { back(m); for (const id of FORWARD) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', 'none'); return; }
  if (m.getLayer(STOPS)) {
    const p = f.stops;
    const radius = own(m, STOPS, 'circle-radius'), stroke = own(m, STOPS, 'circle-stroke-width'), ring = own(m, STOPS, 'circle-stroke-color'), fill = own(m, STOPS, 'circle-color');
    put(m, STOPS, 'circle-radius', p > 0 ? scaleOpacity(radius, 1 + 0.8 * p) : radius);
    put(m, STOPS, 'circle-stroke-width', p > 0 ? scaleOpacity(stroke ?? 1, 1 + 1.2 * p) : stroke);
    put(m, STOPS, 'circle-stroke-color', p > 0 && typeof ring === 'string' && ring.startsWith('#') ? mixHex(ring.slice(0, 7), WARM, p) : ring);
    put(m, STOPS, 'circle-color', p > 0 && typeof fill === 'string' && fill.startsWith('#') ? mixHex(fill.slice(0, 7), WARM, 0.7 * p) : fill);
  }
  // One mode forward
  // without touching an expression that reads the features (a change of one makes MapLibre reload the whole source,
  // every frame of the move): the mode's lines drawn again over the network by three layers of their own (a glow, a
  // casing, a core) whose paint is plain numbers and colours, and the network under them dimmed by a number.
  const k = f.mode ? Math.round(f.k * 20) / 20 : 0, mode = f.mode ?? '';
  for (const id of [LINES, HALO, CASING]) {
    if (!m.getLayer(id)) continue;
    const o = own(m, id, 'line-opacity');
    put(m, id, 'line-opacity', k > 0 ? scaleOpacity(o, 1 - DIM * k) : o);
  }
  if (mode) forward(m, mode, k);
  else for (const id of FORWARD) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', 'none');
  // Dev only (`&debugLayers=1`): the map with the stops lit and with the trolleybuses forward.
  if (f.stops >= 0.99) dumpLayers(m, 'stops-lit', { focus: f });
  if (k >= 1) dumpLayers(m, 'trolleybus-forward', { focus: f });
}

/** Follow the clip's focus on this map; called after each build of the layers (puts the current focus on them). */
export function wireFocus(m: MLMap, place?: Place) {
  if (place) ringPlace = place;
  onFocus((f) => applyFocus(m, f));
  const f = focusNow();
  if (f) applyFocus(m, f);
}
