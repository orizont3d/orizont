// The start screen on the globe: NASA Black Marble night lights as a raster over the dark basemap, the curated
// cities as pulsing warm points with a label, a click on one picks it. The original globe's eruption pulse, as a style image.
import { GLOBE_VIEW } from '../core/initial-state';
import { NIGHT_LIGHTS_ATTRIBUTION } from '../core/live-source';
import type { Map as MLMap, MapMouseEvent } from 'maplibre-gl';
import { putGeoJson } from './geojson-source';
import type { FeatureCollection } from 'geojson';
import { fxOf } from '../core/fx';
import type { Theme } from '../core/types';
import { isBelow } from '../core/breakpoints';
import { animSeconds } from '../core/anim-clock';
import type { Quake } from '../core/quakes';
import { canvasImage } from './canvas-image';
import { GLOBE_LOOK } from '../ui/globe-skin';
import { sunAltitude } from '../core/night-time';
import { nextFrame, tooSoon } from './frame-cap';
import { debugParam } from '../core/debug-flags';

const LIGHTS = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png';
const SRC = 'home/cities';
// Global bathymetry and relief: the open Terrain Tiles (Mapzen / AWS Open Data; ETOPO1 and GEBCO-derived depths
// under the sea), coloured on the GPU by MapLibre's colour-relief layer: depth bands from the shelf to the trenches,
// the land left transparent. Shown as the textured planet gives way (zoom 3.5 and closer).
const BATHY = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';


/** A pulsing place marker drawn frame by frame (MapLibre's StyleImageInterface): the final globe's
 *  warm-white core with a sun contour, whatever the theme (the globe is the same planet in every theme). */
function pulsingDot(m: MLMap, size = 72) {
  const accent = GLOBE_LOOK.warm;
  let last = -1;
  return canvasImage(size, (ctx) => {
    // 30 frames a second (frame-cap.ts): a skipped frame keeps the last picture and asks for the next one.
    const now = animSeconds();
    if (tooSoon(last, now)) { nextFrame(m); return false; }
    last = now;
    const t = ((now * 1000) % 1800) / 1800;
    const r = size / 2;
    ctx.clearRect(0, 0, size, size);
    ctx.beginPath(); ctx.arc(r, r, r * (0.35 + 0.55 * t), 0, Math.PI * 2);
    ctx.fillStyle = accent; ctx.globalAlpha = 0.35 * (1 - t); ctx.fill();
    ctx.globalAlpha = 1;
    const glow = ctx.createRadialGradient(r, r, 0, r, r, r * 0.5);
    glow.addColorStop(0, accent); glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.55; ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(r, r, r * 0.5, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    // The contour 2.5 CSS px (the image is drawn at pixelRatio 2).
    ctx.beginPath(); ctx.arc(r, r, r * 0.17, 0, Math.PI * 2); ctx.fillStyle = GLOBE_LOOK.core; ctx.strokeStyle = accent; ctx.lineWidth = 5; ctx.fill(); ctx.stroke();
    return true;
  });
}

const SPACE_DEBUG = debugParam('space');

import { onHomeScreen } from './home-screen';
import { warmPlace } from '../core/place-warm';
export { onHomeScreen };

type HomePlace = { id: string; name: string; lng: number; lat: number };
/** The places of the start globe (kept so a new moment can say again which of them are in the night). */
let homePlaces: HomePlace[] = [];

export function placeFeatures(cities: HomePlace[], when: Date): FeatureCollection {
  const night = (lng: number, lat: number) => (sunAltitude(lng, lat, when) < -6 ? 1 : 0);
  return { type: 'FeatureCollection', features: [
    ...cities.map((c) => ({ type: 'Feature' as const, properties: { id: c.id, name: c.name, far: 0, night: night(c.lng, c.lat) }, geometry: { type: 'Point' as const, coordinates: [c.lng, c.lat] } })),
    ...placeGroups(cities).map((g) => ({ type: 'Feature' as const, properties: { id: g.id, name: g.label, far: 1, night: night(g.lng, g.lat) }, geometry: { type: 'Point' as const, coordinates: [g.lng, g.lat] } })),
  ] };
}

/** The globe stays hidden until the textured planet has drawn once (no flash of the bare base map), at most 10 s. */
function reveal(m: MLMap, fallback = false) { const el = m.getContainer(); el.classList.add('globe-ready'); if (fallback) el.classList.add('globe-fallback'); }
function hideUntilReady(m: MLMap) {
  const el = m.getContainer();
  if (el.classList.contains('globe-ready')) return;
  el.classList.add('globe-pending');
  // Only a safety net: the reveal comes from the first textured frame (or at once if the space layer fails).
  window.setTimeout(() => { if (!el.classList.contains('globe-ready')) reveal(m, true); }, 10000);
}

let space: { setColors: (c: { rim: string; warm: string; night: string }) => void; setLook: (l: ReturnType<typeof fxOf>['atmosphere'], rim: string) => void; setDate: (d: Date | null) => void } | null = null;
/** The moment shown on the globe (the time machine); kept so a space layer created later starts on it. */
let moment: Date | null = null;

/** The atmosphere's colours from the theme: the rim in its secondary accent, the warm terminator in its sun. */
const spaceColors = (theme: Theme) => ({ rim: theme.ui?.['accent-secondary'] ?? '#39a9ff', warm: theme.ui?.sun ?? '#ffd166', night: '#02070c' });

/** Population spikes: off by default; their code is loaded with the first globe that asks for them. */
function applySpikes(m: MLMap, theme: Theme, before?: string) {
  if (fxOf(theme).spikes.enabled || m.getLayer('fx:home-spikes')) void import('./pop-spikes-layer').then(({ setSpikes }) => setSpikes(m, theme, fxOf(theme).spikes, before));
}

/** The Three.js space layer, loaded on demand (its own chunk); the day wash polygons stay as the fallback. */
async function addSpace(m: MLMap, theme: Theme, before?: string): Promise<boolean> {
  try {
    const { SpaceLayer } = await import('../three/space-layer');
    const colors = spaceColors(theme);
    const look = fxOf(theme).atmosphere;
    if (m.getLayer('three:space')) { space?.setColors(colors); space?.setLook(look, colors.rim); return true; }
    const layer = new SpaceLayer(colors, SPACE_DEBUG, look);
    layer.setDate(moment);
    layer.onReady = () => reveal(m);
    space = layer;
    m.addLayer(layer, before);
    return true;
  } catch (e) {
    console.warn('space layer unavailable, using the base map', e);
    reveal(m, true);
    return false;
  }
}

/** A tuned look on the start globe (the?tune=1 panel): the atmosphere and the population spikes take it. */
export function refreshHomeLook(m: MLMap, theme: Theme) {
  if (!onHomeScreen.has(m)) return;
  const colors = spaceColors(theme);
  if (m.getLayer('three:space')) { space?.setColors(colors); space?.setLook(fxOf(theme).atmosphere, colors.rim); }
  const firstSymbol = m.getStyle().layers.find((l) => l.type === 'symbol')?.id;
  // Finish F4: a 10 degree graticule on the globe, faint, under the labels (the globe reads as a sphere when it turns).
  putGeoJson(m, 'home/graticule', graticule(10));
  // The graticule's pale lines read as a ring at the limb: not on the start globe (the sky picture on).
  if (!fxOf(theme).atmosphere.skyMap && !m.getLayer('fx:home-graticule')) m.addLayer({ id: 'fx:home-graticule', type: 'line', source: 'home/graticule', maxzoom: 6,
    paint: { 'line-color': '#9fd3d6', 'line-width': ['match', ['get', 'kind'], 'equator', 1, 0.6] as never, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 1, 0.22, 5.5, 0] as never } }, firstSymbol);
  applySpikes(m, theme, firstSymbol);
}

export function placeGroups(cities: { id: string; name: string; lng: number; lat: number; days?: number }[], km = 250) {
  const groups: { id: string; name: string; lng: number; lat: number; n: number; days: number }[] = [];
  const near = (a: { lng: number; lat: number }, b: { lng: number; lat: number }) => Math.hypot((a.lng - b.lng) * Math.cos(((a.lat + b.lat) / 2) * Math.PI / 180), a.lat - b.lat) * 111.32 < km;
  for (const c of cities) {
    const g = groups.find((x) => near(x, c));
    if (!g) { groups.push({ id: c.id, name: c.name, lng: c.lng, lat: c.lat, n: 1, days: c.days ?? 0 }); continue; }
    g.n++;
    if ((c.days ?? 0) > g.days) Object.assign(g, { id: c.id, name: c.name, lng: c.lng, lat: c.lat, days: c.days ?? 0 });
  }
  return groups.map((g) => ({ ...g, label: g.n > 1 ? `${g.name.split(/[-\s]/)[0]} · ${g.n}` : g.name }));
}

/** The start globe's labels kept quiet: the basemap's place names (countries, regions, cities, villages) and inner
 *  borders hidden. All put back as they were when the start screen closes; a story or module asks for the labels it
 *  needs. */
const quieted = new WeakMap<MLMap, { id: string; visibility: unknown }[]>();
export function quietBasemap(m: MLMap, on: boolean) {
  const was = quieted.get(m);
  if (!on) {
    if (!was) return;
    for (const l of was) {
      if (!m.getLayer(l.id)) continue;
      m.setLayoutProperty(l.id, 'visibility', (l.visibility ?? 'visible') as never);
    }
    quieted.delete(m);
    return;
  }
  // Still quiet (the same style): nothing to do. A new style (another theme) brought its layers back: quiet them again.
  if (was && was.every((l) => !m.getLayer(l.id) || m.getLayoutProperty(l.id, 'visibility') === 'none')) return;
  quieted.delete(m);
  const saved: NonNullable<ReturnType<typeof quieted.get>> = [];
  for (const l of m.getStyle().layers) {
    if (!('source-layer' in l) || l.id.startsWith('fx:') || l.id.startsWith('od:')) continue;
    saved.push({ id: l.id, visibility: m.getLayoutProperty(l.id, 'visibility') });
    m.setLayoutProperty(l.id, 'visibility', 'none');
  }
  quieted.set(m, saved);
}

/** The start globe's framing: centred in the space the panel leaves (the panel's width as left padding; on a
 *  phone the sheet's height at the bottom), and, from the default start view, a zoom at which the globe fills ~72 % of
 *  the free height (MapLibre's globe: diameter = 512 x 2^zoom / pi px). */
export function composeGlobe(m: MLMap) {
  const c = m.getContainer(), w = c.clientWidth, h = c.clientHeight;
  const phone = isBelow(w, 'large');
  const panel = document.querySelector<HTMLElement>('.home');
  const left = !phone && panel ? Math.round(panel.getBoundingClientRect().right) : 0;
  const bottom = phone && panel ? Math.round(panel.getBoundingClientRect().height) : 0;
  m.setPadding({ left, top: 0, right: 0, bottom });
  const free = Math.max(200, Math.min(h - bottom, w - left));
  const zoom = Math.max(0.8, Math.min(3, Math.log2((0.72 * free * Math.PI) / 512)));
  if (Math.abs(m.getZoom() - GLOBE_VIEW.zoom) < 0.05) m.jumpTo({ zoom });
}

export function setHome(m: MLMap, theme: Theme, on: boolean, cities: { id: string; name: string; lng: number; lat: number }[], reducedMotion: boolean, onPick?: (id: string) => void): (() => void) | undefined {
  const layers = ['fx:home-lights', 'fx:home-day', 'fx:home-cities', 'fx:home-labels', 'three:space', 'fx:home-bathy', 'fx:home-spikes', 'fx:home-graticule'];
  if (m.getLayer('fx:home-day')) m.removeLayer('fx:home-day');
  if (!on) {
    onHomeScreen.delete(m);
    clearHomeMoment(m);
    quietBasemap(m, false);
    m.setPadding({ left: 0, top: 0, right: 0, bottom: 0 });
    for (const id of layers) if (m.getLayer(id)) m.removeLayer(id);
    return undefined;
  }
  onHomeScreen.add(m);
  hideUntilReady(m);
  quietBasemap(m, true);
  composeGlobe(m);
  m.setSky({ 'sky-color': '#02070c', 'horizon-color': '#02070c', 'fog-color': '#02070c', 'fog-ground-blend': 0, 'horizon-fog-blend': 0, 'sky-horizon-blend': 0, 'atmosphere-blend': 0 });
  if (!m.getSource('home/lights')) m.addSource('home/lights', { type: 'raster', tiles: [LIGHTS], tileSize: 256, maxzoom: 8, attribution: NIGHT_LIGHTS_ATTRIBUTION });
  homePlaces = cities;
  putGeoJson(m, SRC, placeFeatures(cities, moment ?? new Date()));
  const firstSymbol = m.getStyle().layers.find((l) => l.type === 'symbol')?.id;
  if (!m.getSource('home/bathy')) m.addSource('home/bathy', { type: 'raster-dem', tiles: [BATHY], encoding: 'terrarium', tileSize: 256, maxzoom: 10, attribution: 'Bathymetry: Terrain Tiles (Mapzen / AWS Open Data; ETOPO1, GEBCO)' });
  if (!m.getLayer('fx:home-bathy')) m.addLayer({
    id: 'fx:home-bathy', type: 'color-relief', source: 'home/bathy',
    paint: {
      // Darker as it deepens, the shelf a light teal, the land transparent (the base map and the lights show there).
      'color-relief-color': ['interpolate', ['linear'], ['elevation'],
        -10000, '#020a16', -6000, '#06203a', -4000, '#0a3354', -2000, '#0f4a6e', -500, '#17668a', -120, '#2b8ca3', -20, '#5fb4bf', -0.5, 'rgba(95,180,191,0.85)', 0, 'rgba(0,0,0,0)'],
      'color-relief-opacity': ['interpolate', ['linear'], ['zoom'], 3, 0, 4.5, 0.9, 9, 0.9, 10.5, 0],
    },
  } as never, firstSymbol);
  if (!m.getLayer('fx:home-lights')) m.addLayer({ id: 'fx:home-lights', type: 'raster', source: 'home/lights', maxzoom: 7, paint: { 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 4, 0.9, 6.5, 0] } }, firstSymbol);
  // The sunlit half of the Earth, right now: a cool wash where it is day; the lights stay on the night side.
  // The planet's skin carries its own night lights, so the tiled ones and the day wash give way while it shows.
  // (A flat "day wash" polygon used to sit here: a ring around the subsolar point crosses the antimeridian and MapLibre
  // fills it as a horizontal band, a second false terminator. The day / night split is the space layer's alone.)
  void addSpace(m, theme, firstSymbol).then((ok) => {
    if (ok && m.getLayer('fx:home-lights')) m.setLayoutProperty('fx:home-lights', 'visibility', 'none');
  });
  applySpikes(m, theme, firstSymbol);
  const dot = `home-dot-${theme.id}`;
  if (!m.hasImage(dot)) m.addImage(dot, reducedMotion ? { ...pulsingDot(m), render() { return false; } } : pulsingDot(m), { pixelRatio: 2 });
  // Far (zoom < 4): one dot and one label per group; near: each place.
  const atZoom = ['case', ['<', ['zoom'], 4], ['==', ['get', 'far'], 1], ['==', ['get', 'far'], 0]];
  if (!m.getLayer('fx:home-cities')) m.addLayer({ id: 'fx:home-cities', type: 'symbol', source: SRC, filter: atZoom as never, layout: { 'icon-image': dot, 'icon-allow-overlap': true } });
  if (!m.getLayer('fx:home-labels')) m.addLayer({
    id: 'fx:home-labels', type: 'symbol', source: SRC, filter: atZoom as never,
    layout: { 'text-field': ['get', 'name'], 'text-font': theme.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 16, 'text-radial-offset': 1.3, 'text-variable-anchor': ['top', 'right', 'left', 'bottom'], 'text-allow-overlap': false, 'text-letter-spacing': 0.08, 'text-max-width': 30 },
    // The final globe's labels: near white on a wide space-black halo, 16 px on one line (the
    // hyphen of Cluj-Napoca no longer breaks it), barely quieter at night; AA on the halo by day and by night.
    paint: { 'text-color': GLOBE_LOOK.labelStrong, 'text-halo-color': GLOBE_LOOK.space, 'text-halo-width': 2.4, 'text-halo-blur': 0.6, 'text-opacity': ['case', ['==', ['get', 'night'], 1], 0.92, 1] as never },
  });
  const click = (e: MapMouseEvent) => { const f = m.queryRenderedFeatures(e.point, { layers: ['fx:home-cities', 'fx:home-labels'] })[0]; if (f && onPick) onPick(String(f.properties?.id)); };
  // A pointer over a place's point warms it (core/place-warm.ts), so its files are asked for from then on
  const enter = (e: MapMouseEvent & { features?: { properties?: Record<string, unknown> | null }[] }) => { m.getCanvas().style.cursor = 'pointer'; const id = e.features?.[0]?.properties?.id; if (id !== undefined && id !== null) warmPlace(String(id)); };
  const leave = () => { m.getCanvas().style.cursor = ''; };
  m.on('click', click);
  m.on('mouseenter', 'fx:home-cities', enter); m.on('mouseleave', 'fx:home-cities', leave);
  m.on('mouseenter', 'fx:home-labels', enter); m.on('mouseleave', 'fx:home-labels', leave);
  // The globe re-centres when the panel folds or the window changes (the "map only" start).
  const relayout = () => composeGlobe(m);
  window.addEventListener('resize', relayout); window.addEventListener('od:relayout', relayout);
  return () => {
    window.removeEventListener('resize', relayout); window.removeEventListener('od:relayout', relayout);
    m.off('click', click);
    m.off('mouseenter', 'fx:home-cities', enter); m.off('mouseleave', 'fx:home-cities', leave);
    m.off('mouseenter', 'fx:home-labels', enter); m.off('mouseleave', 'fx:home-labels', leave);
    leave();
  };
}

const QUAKES = 'home/quakes';

/** The time machine: the space layer's moment and the earthquakes of the 30 days before it (or of the past day, live).
 *  A ring per quake, sized by magnitude, in the cool "live" family, lighter the shallower, fainter the older it is; the
 *  strongest carries its magnitude. The original globe's quakes, on MapLibre's own globe. */
export function setHomeMoment(m: MLMap, theme: Theme, when: Date | null, quakes: Quake[]) {
  moment = when;
  space?.setDate(when);
  if (m.getSource(SRC) && homePlaces.length) putGeoJson(m, SRC, placeFeatures(homePlaces, when ?? new Date()));
  const shownQuakes = fxOf(theme).atmosphere.skyMap ? [] : quakes;
  const data = { type: 'FeatureCollection' as const, features: shownQuakes.map((q, i) => ({ type: 'Feature' as const, id: i,
    properties: { mag: q.mag, depth: q.depth, age: q.daysBefore, label: i === 0 ? `M${q.mag.toFixed(1)}` : '' },
    geometry: { type: 'Point' as const, coordinates: [q.lng, q.lat] } })) };
  putGeoJson(m, QUAKES, data);
  const live = GLOBE_LOOK.live;
  const colour = ['interpolate', ['linear'], ['get', 'depth'], 0, '#b8fdff', 70, live, 300, GLOBE_LOOK.liveDeep];
  const radius = ['interpolate', ['exponential', 1.6], ['get', 'mag'], 2.5, 1, 4.5, 2.1, 6, 4.2, 7, 7, 8, 10.5, 9, 15.4];
  const fade = ['interpolate', ['linear'], ['get', 'age'], 0, 1, 30, 0.35];
  const before = m.getLayer('fx:home-cities') ? 'fx:home-cities' : undefined;
  if (!m.getLayer('fx:quakes-halo')) {
    m.addLayer({ id: 'fx:quakes-halo', type: 'circle', source: QUAKES, paint: { 'circle-color': colour as never, 'circle-radius': ['*', 2.6, radius] as never, 'circle-blur': 1, 'circle-opacity': ['*', 0.45, fade] as never, 'circle-pitch-alignment': 'map' } }, before);
    m.addLayer({ id: 'fx:quakes', type: 'circle', source: QUAKES, paint: { 'circle-color': colour as never, 'circle-radius': radius as never, 'circle-opacity': ['*', 0.25, fade] as never, 'circle-stroke-color': colour as never, 'circle-stroke-width': 1.2, 'circle-stroke-opacity': ['*', 0.95, fade] as never, 'circle-pitch-alignment': 'map' } }, before);
    m.addLayer({ id: 'fx:quakes-label', type: 'symbol', source: QUAKES, filter: ['!=', ['get', 'label'], ''],
      layout: { 'text-field': ['get', 'label'], 'text-font': theme.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 12, 'text-offset': [0, -1.6], 'text-allow-overlap': true },
      paint: { 'text-color': live, 'text-halo-color': GLOBE_LOOK.space, 'text-halo-width': 1.5 } }, before);
  }
}

export function clearHomeMoment(m: MLMap) {
  for (const id of ['fx:quakes-label', 'fx:quakes', 'fx:quakes-halo']) if (m.getLayer(id)) m.removeLayer(id);
}

/** Finish F4: meridians and parallels every `step` degrees as lines (the parallels densified so they follow the
 *  sphere; the poles left out), the equator marked. */
export function graticule(step = 10): FeatureCollection {
  const features: FeatureCollection['features'] = [];
  for (let lng = -180; lng < 180; lng += step) {
    const c: [number, number][] = [];
    for (let lat = -80; lat <= 80; lat += 2) c.push([lng, lat]);
    features.push({ type: 'Feature', properties: { kind: 'meridian', v: lng }, geometry: { type: 'LineString', coordinates: c } });
  }
  for (let lat = -80; lat <= 80; lat += step) {
    const c: [number, number][] = [];
    for (let lng = -180; lng <= 180; lng += 2) c.push([lng, lat]);
    features.push({ type: 'Feature', properties: { kind: lat === 0 ? 'equator' : 'parallel', v: lat }, geometry: { type: 'LineString', coordinates: c } });
  }
  return { type: 'FeatureCollection', features };
}
