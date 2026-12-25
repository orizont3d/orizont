// The population spikes on the start globe: the packed cells loaded once, squares extruded by people, coloured on
// the theme's ramp by people (log), fading to the tip. Under the cities' dots and labels.
import type { Map as MLMap } from 'maplibre-gl';
import type { Theme } from '../core/types';
import { decodeSpikes, spikeSquares, type Spike, type SpikesLook } from '../core/pop-spikes';
import { rampOf } from '../core/hypso';

let cache: Promise<Spike[] | null> | null = null;
const load = (base: string) => (cache ??= fetch(`${base}globe/pop-spikes.bin`).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => (b ? decodeSpikes(b) : null)).catch(() => null));

const SRC = 'home/pop-spikes', LAYER = 'fx:home-spikes';

export async function setSpikes(m: MLMap, theme: Theme, look: SpikesLook, before?: string) {
  if (!look.enabled) { if (m.getLayer(LAYER)) m.removeLayer(LAYER); return; }
  const spikes = await load(import.meta.env.BASE_URL ?? './');
  if (!spikes || !m.getStyle()) return;
  const data = spikeSquares(spikes, 5 * look.radius, look);
  const src = m.getSource(SRC) as { setData?: (d: unknown) => void } | undefined;
  if (src?.setData) src.setData(data); else m.addSource(SRC, { type: 'geojson', data, attribution: 'Population: GHS-POP R2023A (JRC, CC BY 4.0)' });
  const ramp = rampOf(look.ramp, theme.palette.ramp);
  const stops = [2000, 20000, 200000, 2000000];
  const color = ['interpolate', ['linear'], ['log10', ['get', 'people']], ...stops.flatMap((p, i) => [Math.log10(p), ramp[Math.min(i, ramp.length - 1)]])];
  if (!m.getLayer(LAYER)) {
    m.addLayer({ id: LAYER, type: 'fill-extrusion', source: SRC, paint: { 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-color': color as never, 'fill-extrusion-opacity': look.opacity, 'fill-extrusion-vertical-gradient': look.tipFade } }, before);
  } else {
    m.setPaintProperty(LAYER, 'fill-extrusion-color', color as never);
    m.setPaintProperty(LAYER, 'fill-extrusion-opacity', look.opacity);
    m.setPaintProperty(LAYER, 'fill-extrusion-vertical-gradient', look.tipFade);
  }
}
