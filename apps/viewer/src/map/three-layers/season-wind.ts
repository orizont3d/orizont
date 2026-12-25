import { type Map as MLMap } from 'maplibre-gl';
import { dataUrl } from '@orizont3d/data/data';
import { type Place, type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { nowWindOf, seasonWindOf, stateOf, type SeasonWindLook, type WindNow } from '../../core/season-wind';
import type { Disc } from '../../core/disc-clip';
import { loadWindFlowFile } from '../wind-flow';
import { newRequest } from '../latest-request';

/** The season's wind as glowing trails inside the disc (three/season-wind-layer.ts). Added once, then a step changes
 *  only its state (fx.seasonWind in the theme's fx.stateKeys); taken away when no step asks for it. The disc is
 *  fx.glassDome's. A missing wind is an error in the console and no trails (null over wrong). */
const windOf = new WeakMap<MLMap, import('../../three/season-wind-layer').SeasonWindLayer>();
const manifests = new Map<string, Promise<Record<string, unknown> | null>>();

export function nowStats(placeId: string): Promise<Record<string, unknown> | null> {
  let p = manifests.get(placeId);
  if (!p) {
    p = fetch(dataUrl(`data/${placeId}/manifest.json`)).then((r) => (r.ok ? r.json() : null)).then((j) => (j?.['weather-forecast']?.stats ?? null) as Record<string, unknown> | null).catch(() => null);
    manifests.set(placeId, p);
  }
  return p;
}

async function windFor(place: Place, look: SeasonWindLook): Promise<WindNow | null> {
  const w = look.source === 'now' ? nowWindOf(await nowStats(place.id)) : seasonWindOf(await loadWindFlowFile(place.id, look.season));
  if (!w) console.error(`fx.seasonWind: no ${look.source === 'now' ? 'weather-forecast now_wind_* in the manifest' : `wind in data/${place.id}/wind-flow-${look.season}.json`}; no trails drawn`);
  return w;
}

export async function setSeasonWind(m: MLMap, place: Place, theme: Theme, before?: string) {
  const latestCall = newRequest(m, 'season-wind');
  const fx = fxOf(theme), look = fx.seasonWind;
  const has = windOf.get(m);
  const dome = fx.glassDome;
  const disc: Disc | null = dome.radius > 0 && (dome.centre[0] || dome.centre[1]) ? { centre: dome.centre, radius: dome.radius } : null;
  if (!look.enabled || !disc) { if (has && m.getLayer(has.id)) m.removeLayer(has.id); windOf.delete(m); return; }
  const wind = await windFor(place, look);
  if (!latestCall() || !m.getStyle()) return;
  const now = windOf.get(m);
  // A step that wants it hidden keeps the layer (opacity 0) so the next step blends in, never reloads.
  const to = stateOf(look, wind);
  if (now) { now.setState(look, disc, to); if (!m.getLayer(now.id)) m.addLayer(now, before); return; }
  const { SeasonWindLayer } = await import('../../three/season-wind-layer');
  if (!latestCall() || windOf.get(m) || !m.getStyle()) return;
  const layer = new SeasonWindLayer(look, disc);
  layer.setFirst(to);
  m.addLayer(layer, before);
  windOf.set(m, layer);
}
