// The X-ray of the globe with the Vrancea nest (three/quake-nest-layer.ts), from the place's `vrancea` source
// (pipeline/sources/vrancea_usgs.py). Loaded only when fx.xray is on and the place has the catalogue.
import type { Map as MLMap } from 'maplibre-gl';
import { dataUrl } from '@orizont3d/data/data';
import { fxOf } from '../core/fx';
import type { Place, Theme } from '../core/types';
import type { QuakeRow } from '../core/vrancea';
import { QuakeNestLayer } from '../three/quake-nest-layer';

const ID = 'three:quake-nest';
const cache = new Map<string, Promise<QuakeRow[]>>();

export async function setXray(m: MLMap, place: Place, theme: Theme) {
  const look = fxOf(theme).xray;
  if (m.getLayer(ID)) m.removeLayer(ID);
  const src = place.sources.vrancea;
  if (!look.enabled || !src) return;
  const url = dataUrl(src.url);
  if (!cache.has(url)) cache.set(url, fetch(url).then((r) => (r.ok ? r.json() : { events: [] })).then((j: { events: QuakeRow[] }) => j.events).catch(() => []));
  const events = await cache.get(url)!;
  if (!events.length || !m.getStyle() || !fxOf(theme).xray.enabled || m.getLayer(ID)) return;
  m.addLayer(new QuakeNestLayer({ ...look, shallow: look.shallow || theme.ui?.sun || '#ff952f', deep: look.deep || theme.ui?.['accent-secondary'] || theme.palette.accent }, events));
}
