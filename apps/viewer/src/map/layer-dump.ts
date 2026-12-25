// Dev only, `&debugLayers=1` in the link: what is on the map at a given moment, written by the dev server to
// apps/viewer/debug/ (scripts/debug-sink.ts), so a layer that stays on screen is named, not guessed. Each dump lists
// every style layer in order (type, visibility, zoom range, draped on the terrain or drawn live, its opacity
// properties as set) with the last code that wrote each of its paint properties, the terrain, the clip's clocks, and
// every canvas on the page (a three.js overlay outside MapLibre would show there).
import type { Map as MLMap } from 'maplibre-gl';

const on = import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).get('debugLayers') === '1';
const DRAPED = new Set(['background', 'fill', 'line', 'raster', 'hillshade', 'color-relief']);
const OPACITY = ['line-opacity', 'fill-opacity', 'circle-opacity', 'circle-stroke-opacity', 'text-opacity', 'icon-opacity', 'fill-extrusion-opacity', 'raster-opacity', 'heatmap-opacity', 'background-opacity', 'hillshade-exaggeration', 'line-width', 'circle-radius', 'line-color'];
const writers = new WeakMap<MLMap, Map<string, { by: string; n: number }>>();
const done = new Set<string>();

/** Record who writes each paint property (the caller's frames), from the map's creation. */
export function watchPaint(m: MLMap) {
  if (!on) return;
  const log = new Map<string, { by: string; n: number }>();
  writers.set(m, log);
  const set = m.setPaintProperty.bind(m);
  m.setPaintProperty = ((id: string, prop: string, value: unknown, opts?: object) => {
    const stack = (new Error().stack ?? '').split('\n').slice(2, 6).map((l) => l.trim().replace(/\?[^:)]*/g, '').replace(/^at /, '').replace(/https?:\/\/[^/]+\//, '')).join(' < ');
    const key = `${id}|${prop}`, was = log.get(key);
    log.set(key, { by: stack, n: (was?.n ?? 0) + 1 });
    return set(id as never, prop as never, value as never, opts as never);
  }) as MLMap['setPaintProperty'];
}

/** Write one dump under `label` (once per label and page load). */
export function dumpLayers(m: MLMap, label: string, extra: Record<string, unknown> = {}) {
  if (!on || done.has(label) || !m.getStyle()) return;
  done.add(label);
  // After the frame is drawn: what this frame's later writers left, as it was on screen.
  m.once('render', () => write(m, label, extra));
  m.triggerRepaint();
}
function write(m: MLMap, label: string, extra: Record<string, unknown>) {
  const log = writers.get(m);
  const layers = m.getLayersOrder().map((id) => {
    const l = m.getLayer(id)!;
    const paint: Record<string, unknown> = {};
    for (const p of OPACITY) { try { const v = m.getPaintProperty(id, p as never); if (v !== undefined) paint[p] = v; } catch { /* not this type */ } }
    const by: Record<string, unknown> = {};
    for (const [k, v] of log ?? []) if (k.startsWith(`${id}|`)) by[k.slice(id.length + 1)] = v;
    return { id, type: l.type, visibility: m.getLayoutProperty(id, 'visibility') ?? 'visible', minzoom: l.minzoom, maxzoom: l.maxzoom, hiddenAtZoom: l.isHidden?.(m.getZoom()), draped: !!m.getTerrain() && DRAPED.has(l.type), paint, writtenBy: by };
  });
  const canvases = [...document.querySelectorAll('canvas')].map((c) => { const r = c.getBoundingClientRect(), s = getComputedStyle(c); return { cls: c.className, parent: c.parentElement?.className, w: Math.round(r.width), h: Math.round(r.height), z: s.zIndex, opacity: s.opacity, display: s.display, visibility: s.visibility }; });
  const body = { label, url: location.href, zoom: m.getZoom(), pitch: m.getPitch(), terrain: m.getTerrain(), ...extra, layers, canvases };
  void fetch('/__od-debug', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => undefined);
}
export const dumping = on;
