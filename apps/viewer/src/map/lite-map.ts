// The map's side of the light 2D mode (core/lite-mode.ts). While it is on, the map is a flat MapLibre map: Mercator,
// north up, pitch 0, no terrain; every extrusion drawn at height 0 (its footprint, in its own colors); every custom
// layer left undrawn except the 2D helpers (the split's scissor). The effects are already taken out of the theme
// (core/lite-fx.ts); this file is the net under them, at the few calls every effect goes through, so an effect nobody
// listed cannot tilt the map, raise a building or draw a Three.js layer on a weak phone. Installed once per map (from
// the app's shell, map/use-lite.ts: MapView itself is not touched) and never for an export; with the mode off every
// call passes through unchanged. What the effects ask for while the map is flat (the heights, the terrain, the
// projection) is kept and given back when the 3D returns.
import type { Map as MLMap } from 'maplibre-gl';
import { flatOptions } from '../core/lite-camera';
import { liteOn } from '../core/lite-mode';
import { BP } from '../core/breakpoints';

const HEIGHTS = ['fill-extrusion-height', 'fill-extrusion-base'] as const;
const isHeight = (prop: string): prop is (typeof HEIGHTS)[number] => (HEIGHTS as readonly string[]).includes(prop);
/** Custom layers that only set 2D GL state (the sound day's split): drawn in 2D too. */
export const LITE_CUSTOM_OK = /^split:/;

type Raw = Pick<MLMap, 'addLayer' | 'setPaintProperty' | 'getPaintProperty' | 'setTerrain' | 'setProjection' | 'jumpTo' | 'easeTo' | 'flyTo' | 'rotateTo' | 'setMaxPitch' | 'setPitch' | 'setBearing'>;
const rawOf = new WeakMap<MLMap, Raw>();
/** The heights the effects asked for while the map is flat (`<layer>|<property>`), put back when the 3D returns. */
const asked = new WeakMap<MLMap, Map<string, unknown>>();
/** The terrain and the projection asked for while the map is flat (the last of each), put back when the 3D returns. */
const askedTerrain = new WeakMap<MLMap, { v: Parameters<MLMap['setTerrain']>[0] }>();
const askedProjection = new WeakMap<MLMap, { v: Parameters<MLMap['setProjection']>[0] }>();
const guarded = new WeakSet<object>();
const undrawn = new Set<string>();

/** A custom layer that draws nothing while the mode is on (it still mounts, so the code that owns it runs as before). */
function guardCustom(layer: { id: string; render?: unknown; prerender?: unknown }) {
  if (guarded.has(layer) || LITE_CUSTOM_OK.test(layer.id)) return;
  guarded.add(layer);
  for (const k of ['render', 'prerender'] as const) {
    const own = layer[k];
    if (typeof own !== 'function') continue;
    layer[k] = function (this: unknown, ...args: unknown[]) {
      if (liteOn()) {
        // One line per layer, so a 3D layer that reached the flat map can be found and declared (core/lite-fx.ts).
        if (!undrawn.has(layer.id)) { undrawn.add(layer.id); console.info(`2D mode: custom layer not drawn: ${layer.id}`); }
        return undefined;
      }
      return (own as (...a: unknown[]) => unknown).apply(this, args);
    };
  }
}

/** The custom layers left undrawn so far (for the checks and the console). */
export const liteUndrawn = () => [...undrawn];

const keyOf = (id: string, prop: string) => `${id}|${prop}`;
const askedOf = (m: MLMap) => { let a = asked.get(m); if (!a) { a = new Map(); asked.set(m, a); } return a; };

/** Every extrusion of the style drawn at height 0, its own heights kept for the way back. */
function flattenExtrusions(m: MLMap, raw: Raw) {
  const style = m.getStyle();
  if (!style) return;
  const a = askedOf(m);
  for (const l of style.layers) {
    if (l.type !== 'fill-extrusion') continue;
    for (const prop of HEIGHTS) {
      try {
        const now = raw.getPaintProperty(l.id, prop);
        if (now === 0) continue;
        if (!a.has(keyOf(l.id, prop))) a.set(keyOf(l.id, prop), now);
        raw.setPaintProperty(l.id, prop, 0);
      } catch { /* a layer on its way out */ }
    }
  }
}

function restoreExtrusions(m: MLMap, raw: Raw) {
  const a = asked.get(m);
  if (!a) return;
  for (const [key, value] of a) {
    const cut = key.lastIndexOf('|'), id = key.slice(0, cut), prop = key.slice(cut + 1);
    if (value === undefined || !m.getLayer(id)) continue;
    try { raw.setPaintProperty(id, prop as never, value as never); } catch { /* the layer changed type meanwhile */ }
  }
  asked.delete(m);
}

/** The smallest text of our own labels on a phone in 2D (the basemap's labels keep their sizes). */
export const LITE_TEXT_FLOOR = 16;
/** A map this narrow gets the floor: the compact class (under 600 CSS px, core/breakpoints.ts). */
export const LITE_NARROW = BP.medium;
const OWN_LABEL = /^(od:|fx:story|fx:subunit|fx:poi-labels|fx:landmark)/;

/** `text-size` with nothing under the floor: a number, or the output stops of a zoom interpolation / step. Anything
 *  else (a data expression) comes back as it is. */
export function floorTextSize(size: unknown, floor = LITE_TEXT_FLOOR): unknown {
  if (typeof size === 'number') return Math.max(floor, size);
  if (!Array.isArray(size)) return size;
  const up = (v: unknown) => (typeof v === 'number' ? Math.max(floor, v) : v);
  if (size[0] === 'interpolate' && Array.isArray(size[2]) && size[2][0] === 'zoom') return size.map((v, i) => (i >= 4 && i % 2 === 0 ? up(v) : v));
  if (size[0] === 'step' && Array.isArray(size[1]) && size[1][0] === 'zoom') return size.map((v, i) => (i >= 2 && i % 2 === 0 ? up(v) : v));
  return size;
}

/** Our own label layers with the text floor (a symbol layer of a module or of the story marks). */
export function floorLabels<T extends { id: string; type: string; layout?: unknown }>(layer: T, floor = LITE_TEXT_FLOOR): T {
  if (layer.type !== 'symbol' || !OWN_LABEL.test(layer.id)) return layer;
  const layout = (layer.layout ?? {}) as Record<string, unknown>;
  if (!('text-field' in layout)) return layer;
  // MapLibre's default text size is 16: a layer without one is already at the floor.
  if (!('text-size' in layout)) return layer;
  return { ...layer, layout: { ...layout, 'text-size': floorTextSize(layout['text-size'], floor) } };
}

const narrow = (m: MLMap) => { try { return m.getContainer().clientWidth < LITE_NARROW; } catch { return false; } };

/** Puts the net on a map (once). Nothing changes until the mode is on. */
export function installLite(m: MLMap) {
  if (rawOf.has(m)) return;
  const raw: Raw = {
    addLayer: m.addLayer.bind(m), setPaintProperty: m.setPaintProperty.bind(m), getPaintProperty: m.getPaintProperty.bind(m),
    setTerrain: m.setTerrain.bind(m), setProjection: m.setProjection.bind(m),
    jumpTo: m.jumpTo.bind(m), easeTo: m.easeTo.bind(m), flyTo: m.flyTo.bind(m), rotateTo: m.rotateTo.bind(m),
    setMaxPitch: m.setMaxPitch.bind(m), setPitch: m.setPitch.bind(m), setBearing: m.setBearing.bind(m),
  };
  rawOf.set(m, raw);
  const own = m as unknown as Record<string, unknown>;
  own.addLayer = (layer: Parameters<MLMap['addLayer']>[0], before?: string) => {
    if (layer.type === 'custom') { guardCustom(layer as never); return raw.addLayer(layer, before); }
    if (liteOn() && layer.type === 'symbol' && narrow(m)) return raw.addLayer(floorLabels(layer as never), before);
    if (layer.type !== 'fill-extrusion' || !liteOn()) return raw.addLayer(layer, before);
    const a = askedOf(m), paint = (layer.paint ?? {}) as Record<string, unknown>;
    for (const prop of HEIGHTS) { if (prop in paint) a.set(keyOf(layer.id, prop), paint[prop]); else a.delete(keyOf(layer.id, prop)); }
    return raw.addLayer({ ...layer, paint: { ...paint, 'fill-extrusion-height': 0, 'fill-extrusion-base': 0 } } as typeof layer, before);
  };
  own.setPaintProperty = (id: string, prop: string, value: unknown, options?: unknown) => {
    if (liteOn() && isHeight(prop) && m.getLayer(id)?.type === 'fill-extrusion') { askedOf(m).set(keyOf(id, prop), value); return m; }
    return (raw.setPaintProperty as (...a: unknown[]) => MLMap)(id, prop, value, options);
  };
  // An effect that reads a height back gets the one asked for, not the flat map's 0 (it may scale it and set it again).
  own.getPaintProperty = (id: string, prop: string) => {
    const a = liteOn() && isHeight(prop) ? asked.get(m) : undefined;
    return a?.has(keyOf(id, prop)) ? a.get(keyOf(id, prop)) : (raw.getPaintProperty as (...x: unknown[]) => unknown)(id, prop);
  };
  own.setTerrain = (options: Parameters<MLMap['setTerrain']>[0]) => {
    if (!liteOn()) return raw.setTerrain(options);
    askedTerrain.set(m, { v: options });
    return raw.setTerrain(null);
  };
  own.setProjection = (projection: Parameters<MLMap['setProjection']>[0]) => {
    if (!liteOn()) return raw.setProjection(projection);
    askedProjection.set(m, { v: projection });
    return raw.setProjection({ type: 'mercator' });
  };
  own.jumpTo = (options: Parameters<MLMap['jumpTo']>[0], eventData?: unknown) => raw.jumpTo(liteOn() ? flatOptions(options) : options, eventData);
  own.easeTo = (options: Parameters<MLMap['easeTo']>[0], eventData?: unknown) => raw.easeTo(liteOn() ? flatOptions(options) : options, eventData);
  own.flyTo = (options: Parameters<MLMap['flyTo']>[0], eventData?: unknown) => raw.flyTo(liteOn() ? flatOptions(options) : options, eventData);
  // The slow turn of a story step has nothing to turn on a map that stays north up.
  own.rotateTo = (bearing: number, options?: Parameters<MLMap['rotateTo']>[1], eventData?: unknown) => (liteOn() ? m : raw.rotateTo(bearing, options, eventData));
  own.setMaxPitch = (maxPitch?: number | null) => raw.setMaxPitch(liteOn() ? 0 : maxPitch);
  own.setPitch = (pitch: number, eventData?: unknown) => raw.setPitch(liteOn() ? 0 : pitch, eventData);
  own.setBearing = (bearing: number, eventData?: unknown) => raw.setBearing(liteOn() ? 0 : bearing, eventData);
  // A new basemap brings its own 3D buildings: flat as well.
  m.on('style.load', () => { if (liteOn()) flattenExtrusions(m, raw); });
}

const rotations = (m: MLMap, on: boolean) => {
  try {
    if (on) { m.dragRotate.enable(); m.touchZoomRotate.enableRotation(); m.touchPitch.enable(); m.keyboard.enableRotation(); }
    else { m.dragRotate.disable(); m.touchZoomRotate.disableRotation(); m.touchPitch.disable(); m.keyboard.disableRotation(); }
  } catch { /* a handler this build does not have */ }
};

const flatNow = new WeakSet<MLMap>();
/** The custom layers already on the map when the net was put on (the shell installs it after the map is made): guarded
 *  as the later ones are. */
function guardMounted(m: MLMap) {
  const style = m.getStyle();
  if (!style) return;
  for (const l of style.layers as { id: string; type: string }[]) {
    if (l.type !== 'custom') continue;
    const impl = (m.getLayer(l.id) as unknown as { implementation?: { id: string; render?: unknown; prerender?: unknown } } | undefined)?.implementation;
    if (impl) guardCustom(impl);
  }
}

/** The map made flat (`on`) or given back its 3D. The modules and the effects are set again by MapView's own look
 *  change (the flat theme differs from the full one, core/lite-fx.ts); the terrain and the projection asked for while
 *  flat come back here. Returns false when the net is not on this map (an export's). */
export function applyLite(m: MLMap, on: boolean, maxPitch = 85): boolean {
  const raw = rawOf.get(m);
  if (!raw) return false;
  if (flatNow.has(m) === on) return true;
  if (on) {
    flatNow.add(m);
    m.stop();
    const was = { pitch: m.getPitch(), zoom: m.getZoom() };
    raw.jumpTo(flatOptions({ pitch: was.pitch, bearing: 0, zoom: was.zoom }));
    raw.setMaxPitch(0);
    rotations(m, false);
    if (m.getStyle()) {
      try { const t = m.getTerrain(); if (t && !askedTerrain.has(m)) askedTerrain.set(m, { v: t }); } catch { /* no terrain yet */ }
      try { const p = m.getProjection(); if (p && !askedProjection.has(m)) askedProjection.set(m, { v: p }); } catch { /* no projection yet */ }
      raw.setTerrain(null); raw.setProjection({ type: 'mercator' }); flattenExtrusions(m, raw); guardMounted(m);
    }
  } else {
    flatNow.delete(m);
    raw.setMaxPitch(maxPitch);
    rotations(m, true);
    if (m.getStyle()) {
      restoreExtrusions(m, raw);
      const t = askedTerrain.get(m), p = askedProjection.get(m);
      try { if (t) raw.setTerrain(t.v); } catch { /* the terrain's source is gone with a style change */ }
      try { if (p) raw.setProjection(p.v); } catch { /* the style is on its way */ }
    } else asked.delete(m);
    askedTerrain.delete(m); askedProjection.delete(m);
  }
  m.triggerRepaint();
  return true;
}

/** Whether the net is on a map (for the checks). */
export const liteInstalled = (m: MLMap) => rawOf.has(m);
