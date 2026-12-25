// The terrain's look: the hypsometric tint and the hillshade, which follows the real sun.
import { setShade } from './valley';
import { hypsoExpression, multiLight, colouredLights, rampOf } from '../core/hypso';
import type { Map as MLMap } from 'maplibre-gl';
import type { Place, Theme } from '../core/types';
import { fxOf } from '../core/fx';
import { GIBS } from '../core/night-glow';
import { mix, smoothstep, type Sun } from './atmosphere';
import { chromaticLights } from '../core/chromatic-hillshade';
import { mistColor, mistExpression, mistShare } from '../core/valley-mist';

/** The hypsometric tint: a `color-relief` layer on the place's terrain, under the hillshade and the roads, its ramp
 *  stretched to `range` (the heights in view) or to the fixed min / max. Added or updated; removed when off. */
export function setHypso(m: MLMap, place: Place, theme: Theme, range?: { min: number; max: number } | null) {
  const h = fxOf(theme).hypso;
  const src = place.sources.terrain;
  if (!h.enabled || !src) { if (m.getLayer('fx:hypso')) m.removeLayer('fx:hypso'); return; }
  const key = `${place.id}/terrain`;
  if (!m.getSource(key)) m.addSource(key, { type: 'raster-dem', tiles: [src.url], encoding: 'terrarium', tileSize: 256, maxzoom: 15 });
  const r = h.stretch && range ? range : { min: h.min, max: Math.max(h.min + 1, h.max) };
  const color = hypsoExpression(r.min, r.max, rampOf(h.ramp, theme.palette.ramp), h.gamma, h.steps) as never;
  if (m.getLayer('fx:hypso')) { m.setPaintProperty('fx:hypso', 'color-relief-color', color); m.setPaintProperty('fx:hypso', 'color-relief-opacity', h.opacity); return; }
  const before = m.getLayer('fx:hillshade') ? 'fx:hillshade' : m.getStyle().layers.find((l) => l.type === 'line')?.id;
  m.addLayer({ id: 'fx:hypso', type: 'color-relief', source: key, maxzoom: 16, paint: { 'color-relief-color': color, 'color-relief-opacity': h.opacity } }, before);
}

/** Finish F6: valley fog on the flat map: a white colour-relief over the hillshade, opaque at the
 *  valley floor and clear `depth` metres above it, so the valleys read as filled with mist; off with 3D terrain (the
 *  height fog does it there), unless fx.valleyFog.drape keeps it draped on the relief. A look, not data: its floor and depth are tunable per place or story step. */
export function setValleyFog(m: MLMap, place: Place, theme: Theme) {
  const v = fxOf(theme).valleyFog;
  const src = place.sources.terrain;
  if (!v.enabled || !src || (m.getTerrain() && !v.drape)) { if (m.getLayer('fx:valley-fog')) m.removeLayer('fx:valley-fog'); return; }
  const key = `${place.id}/terrain`;
  if (!m.getSource(key)) m.addSource(key, { type: 'raster-dem', tiles: [src.url], encoding: 'terrarium', tileSize: 256, maxzoom: 15 });
  const color = mistExpression(v, mistColor(v, theme.mode)) as never;
  if (m.getLayer('fx:valley-fog')) { m.setPaintProperty('fx:valley-fog', 'color-relief-color', color); return; }
  const before = m.getStyle().layers.find((l) => l.type === 'line')?.id;
  m.addLayer({ id: 'fx:valley-fog', type: 'color-relief', source: key, maxzoom: 16, paint: { 'color-relief-color': color, 'color-relief-opacity': v.bySun ? (mistShown.get(m) ?? 0) : 1 } }, before);
}

/** The mist's share last set on each map (with fx.valleyFog.bySun it follows the Sun: setHillshadeSun). */
const mistShown = new WeakMap<MLMap, number>();

/** The valley mist on the clock: its layer's opacity is the Sun's share (core/valley-mist.ts), set only when it changes. */
export function setValleyMistSun(m: MLMap, sun: Sun, theme?: Theme) {
  const share = mistShare(sun.altitude, fxOf(theme).valleyFog);
  mistShown.set(m, share);
  if (m.getLayer('fx:valley-fog') && m.getPaintProperty('fx:valley-fog', 'color-relief-opacity') !== share) m.setPaintProperty('fx:valley-fog', 'color-relief-opacity', share);
}

/** The maps whose hillshade is in the chromatic look now (its layer; its paint). */
const chromaOn = new WeakSet<MLMap>();
const chromaPainted = new WeakSet<MLMap>();

/** Hillshade under the roads (civic "document" mode), from the place's terrain source. */
export function addHillshade(m: MLMap, place: Place, theme: Theme) {
  // The chromatic hillshade (fx.chromaticHillshade) brings its own layer on a theme without one, and takes it away
  // (or gives the theme's back) when it is turned off.
  const chroma = fxOf(theme).chromaticHillshade.enabled;
  if (!chroma && chromaOn.has(m)) { chromaOn.delete(m); if (m.getLayer('fx:hillshade')) m.removeLayer('fx:hillshade'); }
  const hs = theme.basemap.hillshade ?? (chroma ? { opacity: 1 } : null);
  const src = place.sources.terrain;
  if (chroma && src) chromaOn.add(m);
  if (!hs || !src || m.getLayer('fx:hillshade')) return;
  const key = `${place.id}/terrain`;
  if (!m.getSource(key)) m.addSource(key, { type: 'raster-dem', tiles: [src.url], encoding: 'terrarium', tileSize: 256, maxzoom: 15 });
  const firstLine = m.getStyle().layers.find((l) => l.type === 'line')?.id;
  const a = hs.opacity ?? 0.25;
  m.addLayer({
    id: 'fx:hillshade', type: 'hillshade', source: key, maxzoom: 16,
    paint: {
      // a theme's own colors and strength (the Art theme: an indigo relief on a near-black ground), else the warm paper's
      'hillshade-exaggeration': fxOf(theme).hillshade.exaggeration,
      'hillshade-shadow-color': hs.shadow ?? `rgba(70, 58, 44, ${a})`,
      'hillshade-highlight-color': hs.highlight ?? `rgba(255, 255, 255, ${a * 0.8})`,
      'hillshade-accent-color': hs.accent ?? `rgba(70, 58, 44, ${a * 0.4})`,
      'hillshade-illumination-direction': 315,
    },
  }, firstLine);
}

/** The night lights as the map's ground, so the map continues the Art globe's
 *  look after the hand-over: NASA Black Marble 2016 from GIBS (the start globe's source, core/night-glow.ts; public
 *  domain, credited on the source), a raster over the background and under the water (the sea stays the theme's
 *  black and the coastline reads), dimmed by the theme. Tiles to zoom 8 (about 500 m a pixel): enough for a country. */
export function addNightGround(m: MLMap, theme: Theme) {
  const nl = theme.basemap.nightLights, id = 'fx:night-ground';
  if (!nl) { if (m.getLayer(id)) m.removeLayer(id); return; }
  if (m.getLayer(id)) return;
  if (!m.getSource(id)) m.addSource(id, { type: 'raster', tiles: [GIBS], tileSize: 256, maxzoom: 8, attribution: 'Night lights: NASA Black Marble 2016 (GIBS)' });
  const layers = m.getStyle().layers, bg = layers.findIndex((l) => l.type === 'background');
  m.addLayer({ id, type: 'raster', source: id, paint: { 'raster-opacity': nl.opacity ?? 0.5, 'raster-brightness-max': nl.brightnessMax ?? 0.3, 'raster-contrast': nl.contrast ?? 0, 'raster-saturation': nl.saturation ?? 0, 'raster-fade-duration': 0 } }, layers[bg + 1]?.id);
}

/** Every hillshade follows the sun: lit from its azimuth, long shadows when it is low, warm at golden hour; a faint
 *  fixed light at night (the terrain stays readable under the street lights). */
export function setHillshadeSun(m: MLMap, sun: Sun, theme?: Theme) {
  const fx = fxOf(theme).hillshade;
  const up = sun.altitude > 0;
  const direction = up ? Math.round(sun.azimuth) : 315;
  const low = up ? 1 - smoothstep(5, 35, sun.altitude) : 0;
  const shadow = up ? mix(['#000000', '#6b4a12'], [1 - sun.golden * 0.8, sun.golden * 0.8]) : '#000000';
  setValleyMistSun(m, sun, theme);
  const chroma = fxOf(theme).chromaticHillshade;
  // Turned off: the modules' own hillshades get their plain light back (the fx layer is rebuilt by addHillshade).
  const undo = !chroma.enabled && chromaPainted.has(m);
  if (chroma.enabled) chromaPainted.add(m); else chromaPainted.delete(m);
  for (const l of m.getStyle().layers) {
    if (l.type !== 'hillshade') continue;
    if (chroma.enabled) {
      // Three lights, a colour each (MapLibre takes a list per direction), whatever the hour: the look's own strength.
      const c = chromaticLights(chroma, sun);
      m.setPaintProperty(l.id, 'hillshade-illumination-anchor', 'map');
      m.setPaintProperty(l.id, 'hillshade-method', 'multidirectional');
      m.setPaintProperty(l.id, 'hillshade-illumination-direction', c.direction); m.setPaintProperty(l.id, 'hillshade-illumination-altitude', c.altitude);
      m.setPaintProperty(l.id, 'hillshade-highlight-color', c.highlight); m.setPaintProperty(l.id, 'hillshade-shadow-color', c.shadow);
      setShade(m, l.id, closerStronger(Math.min(1, Math.max(0, chroma.strength))));
      continue;
    }
    if (undo) { m.setPaintProperty(l.id, 'hillshade-highlight-color', '#FFFFFF'); m.setPaintProperty(l.id, 'hillshade-shadow-color', '#000000'); }
    const base = l.id.startsWith('fx:') ? fx.exaggeration : fx.module ?? 0.35;
    m.setPaintProperty(l.id, 'hillshade-illumination-anchor', 'map');
    // With the hypsometric tint, the hillshade lights from four directions around the sun; otherwise from the sun.
    const multi = fxOf(theme).hypso.enabled && fxOf(theme).hypso.multidirectional;
    m.setPaintProperty(l.id, 'hillshade-method', multi ? 'multidirectional' : 'standard');
    if (multi) {
      const ml = multiLight(sun.azimuth, up);
      m.setPaintProperty(l.id, 'hillshade-illumination-direction', ml.direction); m.setPaintProperty(l.id, 'hillshade-illumination-altitude', ml.altitude);
      // F1: one colour per light (MapLibre takes a list per direction); back to single colours without it.
      const c = fxOf(theme).hypso.colouredLight ? colouredLights(up) : null;
      m.setPaintProperty(l.id, 'hillshade-highlight-color', c ? c.highlight : '#FFFFFF');
      if (c) m.setPaintProperty(l.id, 'hillshade-shadow-color', c.shadow);
    }
    else {
      m.setPaintProperty(l.id, 'hillshade-illumination-direction', direction);
      if ((fx.altitude ?? 0) > 0) m.setPaintProperty(l.id, 'hillshade-illumination-altitude', fx.altitude);
    }
    // From z15 the relief reads stronger, to twice at z17.
    setShade(m, l.id, closerStronger(Math.min(1, up ? base + fx.lowSunBoost * low : base * (fx.night ?? 0.7))));
    if (!l.id.startsWith('fx:') && !(multi && fxOf(theme).hypso.colouredLight)) m.setPaintProperty(l.id, 'hillshade-shadow-color', shadow);
  }
}

/** A hillshade's exaggeration as is up to z15, growing to twice (at most 1) at z17: wide frames unchanged. */
export const closerStronger = (e: number) => ['interpolate', ['linear'], ['zoom'], 15, e, 17, Math.min(1, e * 2)];
