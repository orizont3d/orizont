import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl';
import { animSeconds, exporting } from '../core/anim-clock';
import { UNKNOWN_H } from '../core/building-look';
import { fxOf } from '../core/fx';
import { computeSight } from '../core/sight-profile';
import { onSightScan, scanGradient, scanHead, sightScanNow } from '../core/sight-scan';
import { perfNote } from '../core/perf';
import type { Place, Theme } from '../core/types';
import { nextFrame } from './frame-cap';

const SRC = 'fx:sight-line', SEEN = 'fx:sight-line-seen', SCAN = 'fx:sight-line-scan', HIDDEN = 'fx:sight-line-hidden', ENDS = 'fx:sight-line-ends', TARGET = 'fx:sight-target', EYE_HALO = 'fx:sight-eye-halo', EYE = 'fx:sight-eye';
const LINE_LAYERS = [ENDS, HIDDEN, SCAN, SEEN, TARGET];

const tokens = new WeakMap<MLMap, object>();
const runs = new WeakMap<MLMap, () => void>();

/** The scan's colour at `alpha` (a hex colour as rgba). */
const rgba = (hex: string, alpha: number) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return `rgba(${c[0]},${c[1]},${c[2]},${alpha})`; };

function drop(m: MLMap) {
  runs.get(m)?.(); runs.delete(m);
  onSightScan(null);
  for (const id of [...LINE_LAYERS, EYE, EYE_HALO]) if (m.getLayer(id)) m.removeLayer(id);
  if (m.getSource(SRC)) m.removeSource(SRC);
}

export async function setSightLine(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).sightLine, token = {};
  tokens.set(m, token);
  runs.get(m)?.(); runs.delete(m);
  const vp = place.viewpoints?.[0], probe = (vp as { probes?: { id: string; lon: number; lat: number; height: number }[] } | undefined)?.probes?.find((p) => p.id === look.probe);
  const terrain = place.sources.terrain;
  if (!look.enabled || !vp || (!probe && !look.eyeOnly) || terrain?.kind !== 'raster-dem') { drop(m); return; }
  const from: [number, number] = [vp.lon, vp.lat];
  const at = before && m.getLayer(before) ? before : undefined, colour = look.color || theme.palette.accent, eyeColour = look.eyeColor || colour;
  // The eye as a mark of its own (a soft halo, a core with a white rim), with the line or alone (`eyeOnly`).
  const eye = (data: GeoJSON.FeatureCollection) => {
    if (m.getSource(SRC)) (m.getSource(SRC) as GeoJSONSource).setData(data);
    else m.addSource(SRC, { type: 'geojson', data, lineMetrics: true });
    const eyeFilter = ['==', ['get', 'part'], 'eye'] as never;
    if (!m.getLayer(EYE_HALO)) m.addLayer({ id: EYE_HALO, type: 'circle', source: SRC, filter: eyeFilter, paint: { 'circle-radius': look.eyeRadius * look.eyeHalo, 'circle-color': eyeColour, 'circle-opacity': 0.28, 'circle-blur': 0.7 } }, at);
    else m.setPaintProperty(EYE_HALO, 'circle-color', eyeColour);
    if (!m.getLayer(EYE)) m.addLayer({ id: EYE, type: 'circle', source: SRC, filter: eyeFilter, paint: { 'circle-radius': look.eyeRadius, 'circle-color': eyeColour, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2.5 } }, at);
    else m.setPaintProperty(EYE, 'circle-color', eyeColour);
  };
  const eyeFeature = { type: 'Feature' as const, properties: { part: 'eye' }, geometry: { type: 'Point' as const, coordinates: from } };
  if (!probe || look.eyeOnly) {
    runs.get(m)?.(); runs.delete(m); onSightScan(null);
    for (const id of LINE_LAYERS) if (m.getLayer(id)) m.removeLayer(id);
    eye({ type: 'FeatureCollection', features: [eyeFeature] });
    return;
  }
  const to: [number, number] = [probe.lon, probe.lat];
  // The same computation as the clip's chart (core/sight-profile.ts computeSight: one promise per place and probe).
  const ts = performance.now();
  const r = (await computeSight(place, look.probe, look.zoom))?.result ?? null;
  perfNote('sight line', performance.now() - ts);
  if (tokens.get(m) !== token || !m.getStyle()) return;
  if (!r) { drop(m); return; }
  const cut = r.blockedAt === null ? to : [from[0] + (to[0] - from[0]) * (r.blockedAt / r.dist), from[1] + (to[1] - from[1]) * (r.blockedAt / r.dist)];
  const data = { type: 'FeatureCollection' as const, features: [
    { type: 'Feature' as const, properties: { part: 'seen' }, geometry: { type: 'LineString' as const, coordinates: [from, cut] } },
    ...(r.seen ? [] : [{ type: 'Feature' as const, properties: { part: 'hidden' }, geometry: { type: 'LineString' as const, coordinates: [cut, to] } }]),
    { type: 'Feature' as const, properties: { part: 'end' }, geometry: { type: 'Point' as const, coordinates: to } },
    eyeFeature,
  ] };
  eye(data);
  const seenFilter = ['==', ['get', 'part'], 'seen'] as never;
  // The line faint under the scan, the scan's head bright over it (a gradient on the line's progress, one paint change
  // a frame: nothing reloads).
  if (!m.getLayer(SEEN)) m.addLayer({ id: SEEN, type: 'line', source: SRC, filter: seenFilter, layout: { 'line-cap': 'round' }, paint: { 'line-color': colour, 'line-width': look.width, 'line-opacity': look.opacity * (look.scan ? 0.35 : 1) } }, at);
  else { m.setPaintProperty(SEEN, 'line-color', colour); m.setPaintProperty(SEEN, 'line-opacity', look.opacity * (look.scan ? 0.35 : 1)); }
  if (look.scan) {
    if (!m.getLayer(SCAN)) m.addLayer({ id: SCAN, type: 'line', source: SRC, filter: seenFilter, layout: { 'line-cap': 'round' }, paint: { 'line-width': look.width * 2, 'line-blur': look.width * 0.6, 'line-opacity': look.opacity, 'line-gradient': scanGradient(0, look.head, colour, rgba(colour, look.tail)) as never } }, at);
  } else if (m.getLayer(SCAN)) m.removeLayer(SCAN);
  if (!m.getLayer(HIDDEN)) m.addLayer({ id: HIDDEN, type: 'line', source: SRC, filter: ['==', ['get', 'part'], 'hidden'], paint: { 'line-color': '#e5484d', 'line-width': look.width, 'line-opacity': look.opacity, 'line-dasharray': [2, 1.5] } }, at);
  if (!m.getLayer(ENDS)) m.addLayer({ id: ENDS, type: 'circle', source: SRC, filter: ['==', ['get', 'part'], 'end'], paint: { 'circle-radius': look.width + 2, 'circle-color': colour, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1.5 } }, at);
  else m.setPaintProperty(ENDS, 'circle-color', colour);
  // The target building in the line's colour: its walls from the buildings' tiles (the roofs layer colours its roof).
  const targetColour = look.targetColor || colour;
  if (look.target && m.getSource('buildings')) {
    if (m.getLayer(TARGET)) { m.setFilter(TARGET, ['==', ['get', 'id'], look.target]); m.setPaintProperty(TARGET, 'fill-extrusion-color', targetColour); }
    else m.addLayer({ id: TARGET, type: 'fill-extrusion', source: 'buildings', 'source-layer': 'buildings', minzoom: 12, filter: ['==', ['get', 'id'], look.target],
      paint: { 'fill-extrusion-color': targetColour, 'fill-extrusion-height': ['coalesce', ['get', 'h'], UNKNOWN_H] as never, 'fill-extrusion-base': ['coalesce', ['get', 'base'], 0] as never, 'fill-extrusion-opacity': 1, 'fill-extrusion-vertical-gradient': true } }, at);
  } else if (m.getLayer(TARGET)) m.removeLayer(TARGET);
  for (const id of [EYE_HALO, EYE]) if (m.getLayer(id)) m.moveLayer(id, at);
  console.info(`sight line: ${look.probe} ${r.seen ? 'seen' : `hidden, blocked at ${Math.round(r.blockedAt!)} m`} of ${Math.round(r.dist)} m (Terrain Tiles z${look.zoom}, bare ground)${look.target ? `, target ${look.target}` : ''}`);
  if (!look.scan) return;
  // The scan: on the clip's clock when a clip drives it (Play, the export: the same frame everywhere), else live.
  const faint = rgba(colour, look.tail);
  const show = (u: number) => { if (m.getLayer(SCAN)) m.setPaintProperty(SCAN, 'line-gradient', scanGradient(scanHead(u, look.period), look.head, colour, faint) as never); };
  onSightScan(show);
  if (exporting()) { show(sightScanNow() ?? 0); return; }
  const t0 = animSeconds();
  let raf = 0, done = false;
  // Out of a clip the scan was repainted on every frame, 60 style changes a
  // second, and the map never rested. Ten a second reads the same on a slow sweep and lets the map go idle between them.
  let last = -1;
  const tick = () => {
    if (done) return;
    const u = animSeconds() - t0;
    if (sightScanNow() === null && u - last >= 0.1) { show(u); last = u; nextFrame(m); }
    raf = requestAnimationFrame(tick);
  };
  tick();
  runs.set(m, () => { if (!done) cancelAnimationFrame(raf); done = true; });
}
