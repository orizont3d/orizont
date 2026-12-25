// The streets over the basemap: the warm halo along the roads by night, the carriageways and their spill of light,
// the street and water names spaced and styled, the first label layer (what our layers go under).
import type { ExpressionSpecification, Map as MLMap } from 'maplibre-gl';
import type { Theme } from '../core/types';
import { grainTile, streetLayers, streetLook, wetLayers } from '../core/street';
import { fxOf } from '../core/fx';
import { isOwnLayer, localNamesFirst } from '../core/local-names';
import { scaleRules } from '../core/generalize';
import { mix, smoothstep, warm, type Sun } from './atmosphere';

/** Id of the basemap's vector source (OpenMapTiles schema), for layers drawn over its roads and places. */
export function vectorSource(m: MLMap): string | undefined {
  // No source then, not an error
  return Object.entries(m.getStyle()?.sources ?? {}).find(([, s]) => s.type === 'vector')?.[0];
}

const HALO_CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor'];
// Three blurred lines over the same roads: a wide faint glow, a medium one, and a thin bright core.
const HALO = [
  { id: 'fx:halo-wide', width: [11, 5, 14, 14, 17, 34], blur: 14, opacity: 0.12, core: false },
  { id: 'fx:halo-mid', width: [11, 2.5, 14, 6, 17, 14], blur: 6, opacity: 0.26, core: false },
  { id: 'fx:halo-core', width: [11, 0.8, 14, 1.6, 17, 3.5], blur: 1.2, opacity: 0.7, core: true },
];
const classWeight: ExpressionSpecification = ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 1, ['secondary', 'tertiary'], 0.75, 0.45];
// A wide, faint glow drawn ABOVE the module layers: it spills over the bases of the buildings along lit streets,
// the way a street lamp lights the facades next to it (the real lamps come with the Three.js layer).
const SPILL = { id: 'fx:halo-spill', width: [12, 10, 15, 26, 17, 60], blur: 24 }; // opacity: fx.glow.spill

/** The lit streets (widths, blur and opacity scaled by fx.glow): added once per style, before the module layers, then dimmed or lit by the hour. */
export function addStreetHalo(m: MLMap, before?: string, theme?: Theme) {
  const source = vectorSource(m);
  if (!source || m.getLayer(HALO[0].id)) return;
  const glow = fxOf(theme).glow;
  for (const h of HALO) {
    m.addLayer({
      id: h.id, type: 'line', source, 'source-layer': 'transportation', minzoom: 10,
      filter: ['all', ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false], ['match', ['get', 'class'], HALO_CLASSES, true, false]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': h.core ? mix([warm(theme), '#ffffff'], [1 - glow.coreWhite, glow.coreWhite]) : warm(theme),
        'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], ...h.width.map((v, i) => (i % 2 ? v * glow.width : v))] as unknown as ExpressionSpecification,
        'line-blur': h.blur * glow.blur,
        'line-opacity': 0,
      },
    }, before);
  }
}

/** The streets at their real width (after the drive mode): from zoom 15 the carriageway and its footways are
 *  drawn as bands whose width is metres on the ground at every zoom (a line width that doubles per zoom), so a car
 *  seen from close drives on a street as wide as the real one, not on a symbol line. Widths by class, a model. */
/** The zoom from which the metre-true streets replace the basemap's road lines, and the basemap lines that stay. */
export const BASEMAP_ROADS_UNTIL = 16;
export const BASEMAP_KEEP = /path|pier|rail|ferry|aerial|tunnel|transit|cable/;

/** At street level (zoom 17+) a pitched view stretches the near street over half the screen, and the basemap repeats
 *  its name and one-way arrows every few hundred pixels of it: "PIATA UNIRII" five times down one block. The spacing
 *  grows with the zoom (x fx.labels.streetNameSpread at zoom 19, 3 by default). */
export function spaceStreetNames(m: MLMap, theme?: Theme) {
  const spread = fxOf(theme).labels.streetNameSpread;
  for (const l of m.getStyle().layers) {
    if (l.type !== 'symbol' || !('source-layer' in l) || !/^transportation/.test(String(l['source-layer']))) continue;
    const look = streetLabelSpacing(l.layout as Record<string, unknown> | undefined, spread);
    if (!look) continue;
    for (const [prop, value] of Object.entries(look)) {
      try { m.setLayoutProperty(l.id, prop as never, value as never); } catch { /* property not valid in this MapLibre */ }
    }
  }
}

/** "DJ107R" ten times down one stretch by the Cora car park at zoom 17-20. The road shields
 *  (OpenMapTiles `ref`, Positron's `highway-shield-*`) are placed with a zoom step ("point" until 11, then "line"), so
 *  the old `=== 'line'` test skipped them and they kept the style's 200 px; and a road cut into many short segments gets
 *  one shield per segment whatever the spacing (MapLibre centres one on a line shorter than it). A ref label therefore
 *  spreads twice as far as a name and carries a collision padding that grows with the zoom, so two copies of the same
 *  shield cannot stand within a few hundred pixels of each other. Pure: the layout properties to set, or null. */
export function streetLabelSpacing(layout: Record<string, unknown> | undefined, spread: number): Record<string, unknown> | null {
  if (!layout) return null;
  const placement = layout['symbol-placement'];
  const onLine = placement === 'line' || (Array.isArray(placement) && JSON.stringify(placement).includes('"line"'));
  if (!onLine) return null;
  const base = typeof layout['symbol-spacing'] === 'number' ? layout['symbol-spacing'] : 250;
  const isRef = 'icon-image' in layout || /"ref"/.test(JSON.stringify(layout['text-field'] ?? ''));
  if (!isRef) return { 'symbol-spacing': ['interpolate', ['linear'], ['zoom'], 16, base, 19, base * spread] };
  const pad = ['interpolate', ['linear'], ['zoom'], 15, 2, 17, 60, 19, 140];
  return {
    'symbol-spacing': ['interpolate', ['linear'], ['zoom'], 15, Math.max(base, 300), 19, Math.max(base, 300) * spread * 2],
    'text-padding': pad,
    ...('icon-image' in layout ? { 'icon-padding': pad } : {}),
  };
}

/** The water names of the basemap, on the curve of the river in every theme (N11, after the USGS hydrography look):
 *  italic, letter-spaced, a quiet colour between the theme's ink and its water, halo in the paper colour; repeated
 *  along long rivers. The glyph server of the basemap (OpenFreeMap) has Noto Sans only, so the serif stays a wish. */
// The serif italic for the water names is a font file of ours (public/fonts/ebgaramond, OFL), declared to MapLibre
// as a font face, so its glyphs are drawn in the browser from the file; the Latin ranges it covers. Letters outside
// them (other scripts on the globe) fall back to the stack's Noto Sans Italic from the glyph server.
const GARAMOND_RANGE = ['U+0000-024F', 'U+0300-036F', 'U+1E00-1EFF', 'U+2000-206F', 'U+20AC', 'U+2122'];
export const WATER_FONT_FACES = {
  'EB Garamond Italic': [{ url: `${import.meta.env.BASE_URL ?? '/'}fonts/ebgaramond/ebgaramond-italic.woff2`, 'unicode-range': GARAMOND_RANGE }],
  // F25: the upright face (weight 500, an instance of the variable font, OFL) for the seas' and lakes' capitals.
  'EB Garamond Medium': [{ url: `${import.meta.env.BASE_URL ?? '/'}fonts/ebgaramond/ebgaramond-medium.woff2`, 'unicode-range': GARAMOND_RANGE }],
  // The hand of the story's notes (Caveat 500, OFL), in the same set so neither call drops the other.
  'Caveat Medium': [{ url: `${import.meta.env.BASE_URL ?? '/'}fonts/caveat/caveat-medium.woff2`, 'unicode-range': GARAMOND_RANGE }],
};

export function styleWaterNames(m: MLMap, theme?: Theme) {
  const w = fxOf(theme).waterLabels;
  if (!w.enabled || !theme) return;
  const own = w.font in WATER_FONT_FACES;
  if (own && typeof m.setFontFaces === 'function') m.setFontFaces(WATER_FONT_FACES);
  const color = w.color || (theme.mode === 'dark' ? mix([theme.palette.ink, '#8fd3f4'], [0.45, 0.55]) : w.lightColor || mix([theme.palette.ink, '#2a6f97'], [0.45, 0.55]));
  for (const l of m.getStyle().layers) {
    if (l.type !== 'symbol' || !('source-layer' in l) || !/^(waterway|water_name)$/.test(String(l['source-layer']))) continue;
    const onLine = l.layout?.['symbol-placement'] === 'line';
    // F25: a sea or a lake (water_name) in spaced capitals of the upright face; a river (waterway) in the italic.
    const caps = w.caps && String(l['source-layer']) === 'water_name';
    const capsOwn = w.capsFont in WATER_FONT_FACES;
    m.setLayoutProperty(l.id, 'text-font', caps ? (capsOwn ? [w.capsFont, 'Noto Sans Regular'] : ['Noto Sans Regular']) : own ? [w.font, 'Noto Sans Italic'] : [w.font]);
    m.setLayoutProperty(l.id, 'text-letter-spacing', caps ? w.capsSpacing : w.letterSpacing);
    m.setLayoutProperty(l.id, 'text-transform', caps ? 'uppercase' : 'none');
    m.setLayoutProperty(l.id, 'text-size', ['interpolate', ['linear'], ['zoom'], 10, w.size * 0.8, 14, w.size, 18, w.size * 1.35]);
    if (onLine) { m.setLayoutProperty(l.id, 'symbol-spacing', w.spacing); m.setLayoutProperty(l.id, 'text-rotation-alignment', 'map'); m.setLayoutProperty(l.id, 'text-pitch-alignment', 'viewport'); }
    m.setPaintProperty(l.id, 'text-color', color);
    m.setPaintProperty(l.id, 'text-opacity', w.opacity);
    m.setPaintProperty(l.id, 'text-halo-color', theme.palette.bg);
    m.setPaintProperty(l.id, 'text-halo-width', 1.3);
  }
}

/** The theme's paint overrides on the basemap's layers (regex on the id). */
// What a theme's overrides changed besides paints (layout properties, filters, zoom ranges),
// with the style's own values, so the next theme on the same style starts from the style and not from the last theme.
type Kept = { layout: Record<string, unknown>; filter?: { v: unknown }; zoom?: [number, number] };
const keptOf = new WeakMap<MLMap, Map<string, Kept>>();
/** A new style has loaded: nothing of the old one is kept. */
export function forgetOverrides(m: MLMap) { keptOf.delete(m); }

export function applyOverrides(m: MLMap, theme: Theme) {
  // the style's own values back first
  for (const [id, k] of keptOf.get(m) ?? []) {
    if (!m.getLayer(id)) continue;
    for (const [prop, value] of Object.entries(k.layout)) { try { m.setLayoutProperty(id, prop as never, value as never); } catch { /* not for this layer */ } }
    if (k.filter) { try { m.setFilter(id, (k.filter.v ?? null) as never); } catch { /* not for this layer */ } }
    if (k.zoom) m.setLayerZoomRange(id, k.zoom[0], k.zoom[1]);
  }
  const layers = m.getStyle().layers;
  const kept = new Map<string, Kept>();
  keptOf.set(m, kept);
  const rules: NonNullable<Theme['basemap']['overrides']> = [...scaleRules(layers as never, theme), ...(theme.basemap.overrides ?? [])];
  for (const rule of rules) {
    const re = new RegExp(rule.match);
    for (const layer of layers) {
      if (!re.test(layer.id)) continue;
      for (const [prop, value] of Object.entries(rule.paint ?? {})) {
        try { m.setPaintProperty(layer.id, prop as never, value as never); } catch { /* property not valid for this layer type */ }
      }
      if (!rule.layout && rule.filter === undefined && rule.minzoom === undefined && rule.maxzoom === undefined) continue;
      const k = kept.get(layer.id) ?? { layout: {} };
      kept.set(layer.id, k);
      for (const [prop, value] of Object.entries(rule.layout ?? {})) {
        try { if (!(prop in k.layout)) k.layout[prop] = m.getLayoutProperty(layer.id, prop as never); m.setLayoutProperty(layer.id, prop as never, value as never); } catch { /* property not valid for this layer type */ }
      }
      if (rule.filter !== undefined) { try { if (!k.filter) k.filter = { v: m.getFilter(layer.id) }; m.setFilter(layer.id, rule.filter as never); } catch { /* not for this layer */ } }
      if (rule.minzoom !== undefined || rule.maxzoom !== undefined) {
        const own = layer as { minzoom?: number; maxzoom?: number };
        if (!k.zoom) k.zoom = [own.minzoom ?? 0, own.maxzoom ?? 24];
        m.setLayerZoomRange(layer.id, rule.minzoom ?? k.zoom[0], rule.maxzoom ?? k.zoom[1]);
      }
    }
  }
  localizeLabels(m);
}

/** Every base label shows the local name before the English one (OpenFreeMap reads `name_en` first). Runs after the
 *  theme's overrides, so a theme that sets its own `text-field` is localized too; our own layers (the globe's country
 *  names in the clip's language) are left alone. Idempotent: an already local field is not set. */
export function localizeLabels(m: MLMap) {
  for (const layer of m.getStyle().layers) {
    if (layer.type !== 'symbol' || isOwnLayer(layer.id)) continue;
    let tf: unknown;
    try { tf = m.getLayoutProperty(layer.id, 'text-field'); } catch { continue; }
    if (tf === undefined) continue;
    const local = localNamesFirst(tf);
    if (local !== tf) { try { m.setLayoutProperty(layer.id, 'text-field', local as never); } catch { /* not for this layer */ } }
  }
}

/** The first basemap label: module and effect layers go under it, above every road and area. */
export function firstLabel(m: MLMap): string | undefined {
  // Some basemap labels come early in the style (water names); inserting before the first one would let
  // the roads drawn after it cover our buildings. Go after the last layer that is not a label.
  const base = m.getStyle().layers.filter((l) => !l.id.startsWith('od:') && !l.id.startsWith('fx:'));
  const lastShape = base.map((l) => l.type !== 'symbol').lastIndexOf(true);
  return base[lastShape + 1]?.id;
}

/** The first basemap road (the `transportation` lines), so a fill can go under the streets
 *  and leave them constant over it; the first label when the style has no roads. */
export function firstRoad(m: MLMap): string | undefined {
  const road = m.getStyle().layers.find((l) => l.type === 'line' && 'source-layer' in l && l['source-layer'] === 'transportation' && !l.id.startsWith('fx:') && !l.id.startsWith('od:'));
  return road?.id ?? firstLabel(m);
}

/** Takes the street layers away (a tuned look puts them back with its colours). */
export function removeCarriageways(m: MLMap) {
  for (const l of m.getStyle().layers) if (l.id.startsWith('fx:street:')) m.removeLayer(l.id);
}

/** The street as a surface: the layers from `streetLayers`, before the first label; the basemap's own road lines
 *  step aside from zoom 16 (pixel widths, so wider or narrower than the street at every distance of a pitched view). */
export function addCarriageways(m: MLMap, before?: string, theme?: Theme) {
  const source = vectorSource(m);
  if (!source || m.getLayer('fx:street:carriageway:primary')) return;
  const look = streetLook(theme);
  for (const l of m.getStyle().layers) {
    if (l.type !== 'line' || !('source-layer' in l) || l['source-layer'] !== 'transportation' || l.id.startsWith('fx:') || l.id.startsWith('od:')) continue;
    if (BASEMAP_KEEP.test(l.id)) continue;
    m.setLayerZoomRange(l.id, l.minzoom ?? 0, Math.min(l.maxzoom ?? 24, BASEMAP_ROADS_UNTIL));
  }
  // Grain: a tile of noise along the asphalt, pixel-sized at every zoom (mottling, not texture).
  const grain = `od-grain-${theme?.id ?? 'default'}`;
  if (look.grain > 0 && !m.hasImage(grain)) m.addImage(grain, { width: 64, height: 64, data: grainTile(64) }, { pixelRatio: 2 });
  for (const layer of streetLayers(source, look, m.getCenter().lat, grain)) m.addLayer(layer, before);
}

/** The spill layer, kept just under the labels (above whatever modules draw); added once, moved on every redraw. */
export function placeStreetSpill(m: MLMap, before?: string, theme?: Theme) {
  const source = vectorSource(m);
  if (!source || !m.getLayer(HALO[0].id)) return;
  if (!m.getLayer(SPILL.id)) {
    m.addLayer({
      id: SPILL.id, type: 'line', source, 'source-layer': 'transportation', minzoom: 12,
      filter: ['all', ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false], ['match', ['get', 'class'], HALO_CLASSES, true, false]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': warm(theme), 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], ...SPILL.width.map((v, i) => (i % 2 ? v * fxOf(theme).glow.width : v))] as unknown as ExpressionSpecification, 'line-blur': SPILL.blur * fxOf(theme).glow.blur, 'line-opacity': 0 },
    }, before);
  } else m.moveLayer(SPILL.id, before);
}

/** Street lights by the hour: full at night, off by day, coming up through the golden hour. */
// A data-driven paint property set again rebuilds the tiles'
// buckets in MapLibre even when its value is the same; the halo's and the spill's opacities are set only when they
// change (per map, rounded to a hundredth).
const haloLast = new WeakMap<MLMap, { k: string; layer: unknown }>();
export const haloKey = (lit: number, glow: { spill: number; opacity: number }) => `${Math.round(lit * 100)}|${glow.spill}|${glow.opacity}`;
export function setStreetHalo(m: MLMap, sun: Sun, theme?: Theme) {
  const lit = 1 - smoothstep(-8, 4, sun.altitude);
  const glow = fxOf(theme).glow;
  // The style's own layer object: a new one after a style reload (its paint back to the default), set again then.
  const k = haloKey(lit, glow), layer = m.getLayer(SPILL.id) ?? m.getLayer(HALO[0]?.id ?? '');
  const was = haloLast.get(m);
  if (was && was.k === k && was.layer === layer) return;
  haloLast.set(m, { k, layer });
  if (m.getLayer(SPILL.id)) m.setPaintProperty(SPILL.id, 'line-opacity', ['*', Math.min(1, glow.spill * lit), classWeight] as ExpressionSpecification);
  for (const h of HALO) {
    if (!m.getLayer(h.id)) continue;
    m.setPaintProperty(h.id, 'line-opacity', ['*', Math.min(1, h.opacity * glow.opacity * lit), classWeight] as ExpressionSpecification);
  }
}

/** The wet streets: on for the hours after real rain, off otherwise; under the labels. */
export function setWetStreets(m: MLMap, wet: boolean, before?: string) {
  const source = vectorSource(m);
  const ids = m.getStyle()?.layers.filter((l) => l.id.startsWith('fx:street:wet:')).map((l) => l.id) ?? [];
  if (!wet || !source) { for (const id of ids) m.removeLayer(id); return; }
  if (ids.length) return;
  for (const layer of wetLayers(source, m.getCenter().lat, 0.32)) m.addLayer(layer, before);
}
