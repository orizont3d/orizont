// The slope and aspect tiles: a protocol `odrelief://<kind>/{z}/{x}/{y}?src=<terrain template>` that reads the place's
// Terrarium tile, computes the slope or aspect (core/relief-analysis.ts) and hands MapLibre a coloured PNG, so the
// analysis is an ordinary raster layer under the roads and labels. Loaded only when fx.relief.mode asks for it.
import { addProtocol, type Map as MLMap } from 'maplibre-gl';
import type { Place, Theme } from '../core/types';
import { fxOf } from '../core/fx';
import { renderRelief, terrariumHeight, tileMetresPerPixel, type ReliefKind } from '../core/relief-analysis';
import { RASTER_MODES } from '../core/relief-classes';

let registered = false;
function register() {
  if (registered) return;
  registered = true;
  addProtocol('odrelief', async (params, abort) => {
    const u = new URL(params.url.replace('odrelief://', 'http://x/'));
    const [, kind, z, x, y] = u.pathname.split('/');
    const src = u.searchParams.get('src')!.replace('{z}', z).replace('{x}', x).replace('{y}', y);
    const res = await fetch(src, { signal: abort.signal });
    if (!res.ok) throw new Error(`terrain tile ${res.status}`);
    const bmp = await createImageBitmap(await res.blob());
    const canvas = new OffscreenCanvas(bmp.width, bmp.height);
    const g = canvas.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(bmp, 0, 0);
    const px = g.getImageData(0, 0, bmp.width, bmp.height);
    const h = new Float32Array(bmp.width * bmp.height);
    for (let k = 0; k < h.length; k++) h[k] = terrariumHeight(px.data[k * 4], px.data[k * 4 + 1], px.data[k * 4 + 2]);
    px.data.set(renderRelief(kind as ReliefKind, h, bmp.width, bmp.height, tileMetresPerPixel(+z, +y, bmp.width), +z, [+x * bmp.width, +y * bmp.height]));
    g.putImageData(px, 0, 0);
    return { data: await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer() };
  });
}

/** The relief technique's raster layer (fx.relief.mode), under the first line of the basemap; removed otherwise. */
export function setReliefAnalysis(m: MLMap, place: Place, theme: Theme) {
  const look = fxOf(theme).relief;
  const src = place.sources.terrain;
  const kind = (RASTER_MODES as readonly string[]).includes(look.mode) ? look.mode : null;
  const id = 'fx:relief-analysis';
  if (m.getLayer(id)) m.removeLayer(id);
  for (const k of RASTER_MODES) if (m.getSource(`relief-${k}`) && k !== kind) m.removeSource(`relief-${k}`);
  if (!kind || !src) return;
  register();
  const key = `relief-${kind}`;
  if (!m.getSource(key)) m.addSource(key, { type: 'raster', tiles: [`odrelief://${kind}/{z}/{x}/{y}?src=${encodeURIComponent(src.url)}`], tileSize: 256, maxzoom: 15 });
  const before = m.getStyle().layers.find((l) => l.type === 'line')?.id;
  m.addLayer({ id, type: 'raster', source: key, paint: { 'raster-opacity': look.opacity, 'raster-resampling': 'nearest' } }, before);
}
