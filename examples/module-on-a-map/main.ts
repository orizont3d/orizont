// The example page: the Cluj-Napoca place, the civic theme and the relief module of this repository, drawn on a plain
// MapLibre GL JS map. No viewer, no React, no data download: the terrain tiles are read from their open source.
import { Map as MLMap, NavigationControl, setWorkerUrl } from 'maplibre-gl';
// MapLibre 6 picks its worker's file at runtime: import it as a URL so the bundler ships it (as the viewer does).
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import placeJson from '../../places/cluj-napoca/place.json';
import themeJson from '../../themes/civic/theme.json';
import relief from '../../modules/relief/index.ts';
import type { Place, Theme } from '../../apps/viewer/src/core/types.ts';
import { moduleOnMap } from './module-on-map.ts';

const place = placeJson as unknown as Place;
const theme = themeJson as unknown as Theme;   // civic extends no other theme, so the file is the whole theme
const lang = 'en' as const;

const drawn = moduleOnMap(place, relief, theme, lang);

setWorkerUrl(workerUrl);
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const map = new MLMap({
  container: 'map',
  style: theme.basemap.style,
  center: place.center as [number, number],
  zoom: place.camera.zoom,
  pitch: place.camera.pitch,
  bearing: place.camera.bearing,
  maxPitch: 85,
  attributionControl: { compact: false },
});
map.addControl(new NavigationControl({ visualizePitch: true }));

map.on('load', () => {
  for (const [id, spec] of Object.entries(drawn.sources)) map.addSource(id, spec);
  // under the basemap's first symbol layer, so the labels stay on top
  const firstSymbol = map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
  for (const layer of drawn.layers) map.addLayer(layer, firstSymbol);
  // the module's own 3D terrain, on a source of its own (a hillshade and the terrain should not share one)
  const terrain = place.sources.terrain;
  if (relief.terrain && terrain?.kind === 'raster-dem') {
    map.addSource('terrain-3d', { type: 'raster-dem', tiles: [terrain.url], encoding: 'terrarium', tileSize: 256, maxzoom: 15 });
    map.setTerrain({ source: 'terrain-3d', exaggeration: relief.terrain });
  }
  if (!reduceMotion) map.easeTo({ bearing: place.camera.bearing + 20, duration: 4000 });
});

// The panel: the question first, then the legend, the credits and the list view, as the viewer does.
const el = (tag: string, text?: string) => { const e = document.createElement(tag); if (text) e.textContent = text; return e; };
document.getElementById('question')!.textContent = relief.question[lang];
document.getElementById('title')!.textContent = `${relief.title[lang]}, ${place.name[lang]}`;
const legend = document.getElementById('legend')!;
for (const item of drawn.legend) {
  const li = el('li');
  const swatch = el('span'); swatch.className = 'swatch'; swatch.style.background = item.color; swatch.setAttribute('aria-hidden', 'true');
  li.append(swatch, item.label);
  legend.append(li);
}
const credits = document.getElementById('credits')!;
for (const text of drawn.credits) credits.append(el('li', text));
document.getElementById('list')!.textContent = relief.listView([], lang).caption[lang];
document.getElementById('story')!.textContent = relief.story([], place, lang);
