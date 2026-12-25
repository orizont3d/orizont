// The relief with no light direction (core/relief-light.ts) as a raster layer: a protocol `odlight://{z}/{x}/{y}`
// reads the place's baked relief-light.pmtiles tile, blends its three layers with fx.reliefLight and hands MapLibre a
// soft black / white overlay PNG, under the first line of the basemap. Loaded only when fx.relief.mode is 'light'.
import { addProtocol, type Map as MLMap } from 'maplibre-gl';
import { PMTiles } from 'pmtiles';
import type { Place, Theme } from '../core/types';
import { fxOf } from '../core/fx';
import { dataUrl } from '@orizont3d/data/data';
import { lakeTint, lightPixel, lightShade, type ReliefLightLook } from '../core/relief-light';

let archive: { url: string; tiles: PMTiles } | null = null;
let look: ReliefLightLook | null = null;
let registered = false;
function register() {
  if (registered) return;
  registered = true;
  addProtocol('odlight', async (params) => {
    const [z, x, y] = params.url.replace('odlight://', '').split('?')[0].split('/').map(Number);
    if (!archive || !look) return { data: new ArrayBuffer(0) };
    const tile = await archive.tiles.getZxy(z, x, y);
    if (!tile?.data) return { data: new ArrayBuffer(0) };
    // The baked values are data, not colour: no premultiplying, no colour-space conversion.
    const bmp = await createImageBitmap(new Blob([tile.data]), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const canvas = new OffscreenCanvas(bmp.width, bmp.height);
    const g = canvas.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(bmp, 0, 0);
    const px = g.getImageData(0, 0, bmp.width, bmp.height), d = px.data;
    for (let k = 0; k < d.length; k += 4) {
      if (d[k + 3] === 0) continue; // outside the baked area
      const [r, gg, b, a] = lightPixel(lightShade(d[k], d[k + 1], d[k + 2], look), look);
      d[k] = r; d[k + 1] = gg; d[k + 2] = b; d[k + 3] = a;
    }
    g.putImageData(px, 0, 0);
    return { data: await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer() };
  });
}

/** The baked relief light for this place (fx.relief.mode 'light'), or nothing without its relief-light source. */
export function setReliefLight(m: MLMap, place: Place, theme: Theme) {
  const fx = fxOf(theme);
  const id = 'fx:relief-light', lakesId = 'fx:relief-lakes';
  for (const l of [id, lakesId]) if (m.getLayer(l)) m.removeLayer(l);
  for (const s of [id, lakesId]) if (m.getSource(s)) m.removeSource(s);
  const src = place.sources['relief-light'];
  if (fx.relief.mode !== 'light' || !src) return;
  const url = dataUrl(src.url);
  if (archive?.url !== url) archive = { url, tiles: new PMTiles(url) };
  look = fx.reliefLight;
  register();
  // The look is part of the tile URL, so a change of weights fetches freshly blended tiles.
  const key = Object.values(look).map((v) => v.toFixed(2)).join(',');
  m.addSource(id, { type: 'raster', tiles: [`odlight://{z}/{x}/{y}?k=${key}&p=${place.id}`], tileSize: 256, minzoom: 10, maxzoom: 12, bounds: undefined, attribution: place.credits[src.credit ?? 'terrain']?.text });
  const before = m.getStyle().layers.find((l) => l.type === 'line')?.id;
  m.addLayer({ id, type: 'raster', source: id, paint: { 'raster-opacity': fx.relief.opacity, 'raster-resampling': 'linear' } }, before);
  // The lakes over the relief: crisp, in the map's water colour, darker ring by ring towards the middle (stylised).
  const lakes = place.sources['relief-lakes'];
  if (!look.lakes || !lakes) return;
  const base = m.getPaintProperty('water', 'fill-color' as never) as unknown;
  const water = typeof base === 'string' && base.startsWith('#') ? base : '#6fa8dc';
  m.addSource(lakesId, { type: 'geojson', data: dataUrl(lakes.url), attribution: place.credits[lakes.credit ?? 'osm']?.text });
  m.addLayer({ id: lakesId, type: 'fill', source: lakesId, layout: { 'fill-sort-key': ['get', 'depth'] },
    paint: { 'fill-color': ['match', ['get', 'depth'], 0, lakeTint(water, 0, look.lakeDepth), 1, lakeTint(water, 1, look.lakeDepth), 2, lakeTint(water, 2, look.lakeDepth), 3, lakeTint(water, 3, look.lakeDepth), lakeTint(water, 4, look.lakeDepth)] as never, 'fill-antialias': true } }, before);
}
