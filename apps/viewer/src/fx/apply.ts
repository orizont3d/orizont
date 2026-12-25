// Every effect of the lot set on the map from the theme's fx (the step's fx merged in), one call at the end of
// map/three-layers.ts chainThreeLayers. Each effect loads its layer only when on, and takes it away when off.
// `&fxoff=lightMap,neonStreets,pressedZone,contactShadow,bokeh,lampSky` turns these off from the link
// (map/fx-off.ts), so a check by exclusion holds.
import type { Map as MLMap } from 'maplibre-gl';
import { fxOf } from '../core/fx';
import { fxOff } from '../map/fx-off';
import type { Place, Theme } from '../core/types';
import { exporting } from '../core/anim-clock';
import { dataUrl } from '@orizont3d/data/data';
import { sunAt } from '../map/atmosphere';
import { latest, nightLights, windowsOf } from '../map/three-layers';
import { setLightsOn } from './lights-on';
import { setThemeEffectLooks } from './clock';
import { metresToPx, zoneEdges } from './pressed-zone';
import { contactPaint } from './contact-shadow';
import { neonPaint } from './neon-streets';
import { poolFallback } from './light-map';
import { setBounce } from './bounce';
import { setRooms } from './rooms';
import { lampSky } from './lamp-sky';

/** Takes a layer away (and forgets it) or keeps it; the lot's layers all follow this. */
function drop(m: MLMap, id: string, of: WeakMap<MLMap, unknown>) { if (m.getLayer(id)) m.removeLayer(id); of.delete(m); }

const geojson = (url: string) => fetch(dataUrl(url)).then((r) => (r.ok ? r.json() : null)).catch(() => null);

const lightMapOf = new WeakMap<MLMap, import('./light-map-layer').LightMapLayer>();
async function setLightMap(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).lightMap;
  // The city layer's own road-lamp pools on MAX while the light map asks for it.
  (windowsOf.get(m) as { setPoolBlend?: (max: boolean) => void } | undefined)?.setPoolBlend?.(look.enabled && look.roadLamps);
  const has = lightMapOf.get(m);
  if (!look.enabled || fxOff('lightMap') || !place.sources.lamps) { drop(m, 'look:light-map', lightMapOf); return; }
  const fallback = poolFallback(look, theme.ui?.sun ?? '#ffd166');
  const night = nightLights(theme, sunAt(place, latest(m).time));
  if (has) { has.setLook(look, fallback, night); if (!m.getLayer(has.id)) m.addLayer(has, before); return; }
  const fc = await geojson(place.sources.lamps.url) as { features: { geometry: { coordinates: [number, number] }; properties: { light: import('../core/street-lamps').LampLight } }[] } | null;
  if (!fc?.features.length || lightMapOf.get(m) || !m.getStyle()) return;
  const { LightMapLayer } = await import('./light-map-layer');
  const layer = new LightMapLayer(fc.features.map((f) => ({ lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], light: f.properties.light })), look, fallback);
  layer.setLook(look, fallback, night);
  m.addLayer(layer, before);
  lightMapOf.set(m, layer);
}

const PZ = 'look:pressed-zone';
const zoneRings = new Map<string, [number, number][][]>();
/** Keeps the band over the day's park fills (added later, on the clip's first frame, at the top of the style). */
function keepPressedOnTop(m: MLMap) {
  const ids = m.getStyle()?.layers.map((l) => l.id) ?? [];
  const mine = ids.indexOf(PZ), over = Math.max(ids.indexOf('fx:park-hero-green'), ids.indexOf('fx:park-asphalt'));
  if (mine >= 0 && over > mine) m.moveLayer(PZ, ids[over + 1]);
}
const pressedWired = new WeakSet<MLMap>();
async function setPressedZone(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).pressedZone;
  if (!look.enabled || fxOff('pressedZone') || !look.src) { if (m.getLayer(PZ)) m.removeLayer(PZ); if (m.getSource(PZ)) m.removeSource(PZ); return; }
  if (!zoneRings.has(look.src)) {
    const gj = await geojson(look.src) as import('geojson').FeatureCollection | null;
    const rings: [number, number][][] = [];
    for (const f of gj?.features ?? []) {
      const g = f.geometry;
      if (g.type === 'Polygon') rings.push(g.coordinates[0] as [number, number][]);
      else if (g.type === 'MultiPolygon') for (const p of g.coordinates) rings.push(p[0] as [number, number][]);
    }
    zoneRings.set(look.src, rings);
  }
  const rings = zoneRings.get(look.src)!;
  if (!rings.length || !m.getStyle()) return;
  const data = zoneEdges(rings, sunAt(place, latest(m).time).azimuth, look.mode);
  const lat = rings[0][0][1];
  const px = (z: number) => metresToPx(look.width, z, lat);
  const width = ['interpolate', ['exponential', 2], ['zoom'], 10, px(10), 22, px(22)] as unknown as number;
  const half = ['interpolate', ['exponential', 2], ['zoom'], 10, px(10) / 2, 22, px(22) / 2] as unknown as number;
  if (m.getSource(PZ)) (m.getSource(PZ) as import('maplibre-gl').GeoJSONSource).setData(data);
  else m.addSource(PZ, { type: 'geojson', data });
  if (!m.getLayer(PZ)) m.addLayer({ id: PZ, type: 'line', source: PZ, layout: { 'line-cap': 'round' }, paint: { 'line-color': ['case', ['<', ['get', 'tone'], 0], '#0b0d12', '#fff1dc'], 'line-opacity': ['*', look.strength, ['get', 'weight']], 'line-width': width, 'line-offset': half, 'line-blur': ['*', 0.7, width] as unknown as number } }, before);
  else { m.setPaintProperty(PZ, 'line-opacity', ['*', look.strength, ['get', 'weight']]); m.setPaintProperty(PZ, 'line-width', width); m.setPaintProperty(PZ, 'line-offset', half); }
  if (!pressedWired.has(m)) { pressedWired.add(m); m.on('styledata', () => keepPressedOnTop(m)); }
  keepPressedOnTop(m);
}

const CS = 'look:contact-shadow';
function setContactShadow(m: MLMap, place: Place, theme: Theme) {
  const look = fxOf(theme).contactShadow;
  const source = `${place.id}/buildings`;
  if (!look.enabled || fxOff('contactShadow') || !m.getSource(source)) { if (m.getLayer(CS)) m.removeLayer(CS); return; }
  const paint = contactPaint(look, place.center[1]);
  if (!m.getLayer(CS)) {
    // Under the first building extrusion, over the ground and the roads.
    const under = m.getStyle().layers.find((l) => l.type === 'fill-extrusion' && (l as { 'source-layer'?: string })['source-layer'] === 'buildings')?.id;
    m.addLayer({ id: CS, type: 'line', source, 'source-layer': 'buildings', minzoom: 13, layout: { 'line-join': 'round' }, paint: paint as never }, under);
  } else for (const [k, v] of Object.entries(paint)) m.setPaintProperty(CS, k as never, v as never);
}

const bokehOf = new WeakMap<MLMap, import('./bokeh-layer').BokehLayer>();
async function setBokeh(m: MLMap, place: Place, theme: Theme) {
  const look = fxOf(theme).bokeh;
  const has = bokehOf.get(m);
  if (!look.enabled || fxOff('bokeh') || !place.sources.lamps) { drop(m, 'look:bokeh', bokehOf); return; }
  const night = nightLights(theme, sunAt(place, latest(m).time));
  if (has) { has.setLook(look, night); if (!m.getLayer(has.id)) m.addLayer(has); return; }
  const fc = await geojson(place.sources.lamps.url) as { features: { geometry: { coordinates: [number, number] }; properties: { light: import('../core/street-lamps').LampLight } }[] } | null;
  if (!fc?.features.length || bokehOf.get(m) || !m.getStyle()) return;
  const { BokehLayer } = await import('./bokeh-layer');
  // The heads at about 8 m (the city's lamps); over everything, labels included: a lens effect.
  const layer = new BokehLayer(fc.features.map((f) => ({ lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], light: f.properties.light, h: 8 })), theme.ui?.sun ?? '#ffd166');
  layer.setLook(look, night);
  m.addLayer(layer);
  bokehOf.set(m, layer);
}

const filmOf = new WeakMap<MLMap, import('./film-lens-layer').FilmLensLayer>();
async function setFilmLens(m: MLMap, theme: Theme) {
  const look = fxOf(theme).filmLens;
  const has = filmOf.get(m);
  if (!look.enabled) { drop(m, 'look:film-lens', filmOf); return; }
  // Always the last layer: the lens sees the whole frame (the clip's cards are drawn after, on their own canvas).
  if (has) { has.setLook(look); if (!m.getLayer(has.id)) m.addLayer(has); else m.moveLayer(has.id); return; }
  const { FilmLensLayer } = await import('./film-lens-layer');
  if (filmOf.get(m) || !m.getStyle()) return;
  const layer = new FilmLensLayer(look);
  m.addLayer(layer);
  filmOf.set(m, layer);
  // Layers added later (the day's park fills, on the clip's first frame) go to the top: keep the lens over them.
  m.on('styledata', () => { const ls = m.getStyle()?.layers; if (filmOf.get(m) === layer && m.getLayer(layer.id) && ls && ls[ls.length - 1].id !== layer.id) m.moveLayer(layer.id); });
}

const NS = 'look:neon-streets';
function setNeonStreets(m: MLMap, place: Place, theme: Theme) {
  const look = fxOf(theme).neonStreets;
  const road = m.getStyle()?.layers.find((l) => l.type === 'line' && (l as { 'source-layer'?: string })['source-layer'] === 'transportation' && !l.id.startsWith('fx:') && !l.id.startsWith('od:') && !l.id.startsWith('look:')) as { id: string; source: string } | undefined;
  if (!look.enabled || fxOff('neonStreets') || !road) { if (m.getLayer(NS)) m.removeLayer(NS); return; }
  const paint = neonPaint(look, theme.ui?.sun ?? '#ffd166', nightLights(theme, sunAt(place, latest(m).time)), place.center[1]);
  if (!m.getLayer(NS)) m.addLayer({ id: NS, type: 'line', source: road.source, 'source-layer': 'transportation', filter: ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service'], true, false], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: paint as never }, road.id);
  else for (const [k, v] of Object.entries(paint)) m.setPaintProperty(NS, k as never, v as never);
}

const farOf = new WeakMap<MLMap, import('./far-focus-layer').FarFocusLayer>();
/** Under the lens pass when it is on (the blur first, the film over it), otherwise the last layer. */
const underFilm = (m: MLMap) => (m.getLayer('look:film-lens') ? 'look:film-lens' : undefined);
async function setFarFocus(m: MLMap, theme: Theme) {
  const look = fxOf(theme).farFocus;
  const has = farOf.get(m);
  if (!look.enabled) { drop(m, 'look:far-focus', farOf); return; }
  if (has) { has.setLook(look); if (!m.getLayer(has.id)) m.addLayer(has, underFilm(m)); else m.moveLayer(has.id, underFilm(m)); return; }
  const { FarFocusLayer } = await import('./far-focus-layer');
  if (farOf.get(m) || !m.getStyle()) return;
  const layer = new FarFocusLayer(look);
  m.addLayer(layer, underFilm(m));
  farOf.set(m, layer);
}

const titleOf = new WeakMap<MLMap, import('./title-pass-layer').TitlePassLayer>();
async function setTitlePassLayer(m: MLMap, theme: Theme) {
  const look = fxOf(theme).titlePass;
  const has = titleOf.get(m);
  if (!look.enabled) { drop(m, 'look:title-pass', titleOf); return; }
  if (has) { if (!m.getLayer(has.id)) m.addLayer(has); return; }
  const { TitlePassLayer } = await import('./title-pass-layer');
  if (titleOf.get(m) || !m.getStyle()) return;
  const layer = new TitlePassLayer();
  m.addLayer(layer);
  titleOf.set(m, layer);
}

const LS = 'look:lamp-sky';
const lampSkyData = new Map<string, import('geojson').FeatureCollection>();
async function setLampSky(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).lampSky;
  if (!look.enabled || fxOff('lampSky') || !place.sources.lamps) { for (const id of [`${LS}:lines`, `${LS}:stars`]) if (m.getLayer(id)) m.removeLayer(id); if (m.getSource(LS)) m.removeSource(LS); return; }
  const key = `${place.id}|${look.link}`;
  if (!lampSkyData.has(key)) {
    const fc = await geojson(place.sources.lamps.url) as { features: { geometry: { coordinates: [number, number] } }[] } | null;
    lampSkyData.set(key, lampSky((fc?.features ?? []).map((f) => f.geometry.coordinates), look.link));
  }
  if (!m.getStyle()) return;
  const data = lampSkyData.get(key)!;
  if (m.getSource(LS)) (m.getSource(LS) as import('maplibre-gl').GeoJSONSource).setData(data);
  else m.addSource(LS, { type: 'geojson', data });
  const night = nightLights(theme, sunAt(place, latest(m).time));
  const lineOp = look.opacity * Math.max(0.35, night);
  if (!m.getLayer(`${LS}:lines`)) m.addLayer({ id: `${LS}:lines`, type: 'line', source: LS, filter: ['==', ['get', 'kind'], 'line'], paint: { 'line-color': look.line, 'line-width': 0.8, 'line-opacity': lineOp } }, before);
  else { m.setPaintProperty(`${LS}:lines`, 'line-color', look.line); m.setPaintProperty(`${LS}:lines`, 'line-opacity', lineOp); }
  const radius = ['interpolate', ['linear'], ['zoom'], 12, 1.2, 16, 2.4, 19, 4] as never;
  if (!m.getLayer(`${LS}:stars`)) m.addLayer({ id: `${LS}:stars`, type: 'circle', source: LS, filter: ['==', ['get', 'kind'], 'star'], paint: { 'circle-color': look.star, 'circle-radius': radius, 'circle-blur': 0.35, 'circle-pitch-alignment': 'map' } }, before);
  else m.setPaintProperty(`${LS}:stars`, 'circle-color', look.star);
}

const revealOf = new WeakMap<MLMap, import('./shape-reveal-layer').ShapeRevealLayer>();
const revealSrc = new WeakMap<MLMap, string>();
async function setShapeRevealLayer(m: MLMap, theme: Theme) {
  const look = fxOf(theme).shapeReveal;
  if (!look.enabled || !look.src) { drop(m, 'look:shape-reveal', revealOf); return; }
  const before = m.getLayer('look:far-focus') ? 'look:far-focus' : underFilm(m);
  const has = revealOf.get(m);
  if (has && revealSrc.get(m) === look.src) { if (!m.getLayer(has.id)) m.addLayer(has, before); return; }
  if (has) drop(m, 'look:shape-reveal', revealOf);
  if (!zoneRings.has(look.src)) {
    const gj = await geojson(look.src) as import('geojson').FeatureCollection | null;
    const g = gj?.features[0]?.geometry;
    zoneRings.set(look.src, g?.type === 'Polygon' ? [g.coordinates[0] as [number, number][]] : g?.type === 'MultiPolygon' ? [g.coordinates[0][0] as [number, number][]] : []);
  }
  const ring = zoneRings.get(look.src)?.[0];
  if (!ring || revealOf.get(m) || !m.getStyle()) return;
  const { ShapeRevealLayer } = await import('./shape-reveal-layer');
  const layer = new ShapeRevealLayer(ring);
  m.addLayer(layer, before);
  revealOf.set(m, layer); revealSrc.set(m, look.src);
}

export async function setEffectLooks(m: MLMap, place: Place, theme: Theme, before?: string) {
  const fx = fxOf(theme);
  setThemeEffectLooks({ lightsOn: fx.lightsOn, titlePass: fx.titlePass, shapeReveal: fx.shapeReveal });
  // Outside a clip (live, a theme change) the windows show the hour's full share.
  if (!fx.lightsOn.enabled && !exporting()) setLightsOn(1);
  await setLightMap(m, place, theme, before);
  await setPressedZone(m, place, theme, before);
  setContactShadow(m, place, theme);
  await setBokeh(m, place, theme);
  setNeonStreets(m, place, theme);
  setBounce(fx.bounce); setRooms(fx.rooms); m.triggerRepaint();
  await setFilmLens(m, theme);
  await setFarFocus(m, theme);
  await setTitlePassLayer(m, theme);
  await setLampSky(m, place, theme, before);
  await setShapeRevealLayer(m, theme);
}
