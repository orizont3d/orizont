import { discOf, inDisc } from '../../core/disc-clip';
import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { dataUrl as sourceUrl } from '@orizont3d/data/data';

const str = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : null);
/** The OSM id and the lane / track counts, read by the bridges only with ?f=poduri (core/bridges-cluj.ts). */
const idOf = (p: { id?: unknown; lanes?: unknown; tracks?: unknown }) => ({ id: str(p.id), lanes: str(p.lanes), tracks: str(p.tracks) });
/** Bridges with volume: while fx.bridges is on and the place has its OSM bridges. */
export const bridgesOf = new WeakMap<MLMap, import('../../three/bridges-layer').BridgesLayer>();
export async function setBridges(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).bridges;
  const has = bridgesOf.get(m);
  if (!look.enabled || !place.sources.bridges) { if (has && m.getLayer('three:bridges')) m.removeLayer('three:bridges'); bridgesOf.delete(m); return; }
  const color = look.color || '#8d8a83';
  if (has) { has.setLook(look, color); if (!m.getLayer('three:bridges')) m.addLayer(has, before); return; }
  const fc = await fetch(sourceUrl(place.sources.bridges.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { features: { geometry: { coordinates: [number, number][] }; properties: { kind: import('../../core/bridges').BridgeKind; level: number; structure: string | null; name?: string | null; id?: string; lanes?: string | null; tracks?: string | null } }[] } | null;
  if (!fc?.features.length || bridgesOf.get(m) || !m.getStyle()) return;
  const { BridgesLayer } = await import('../../three/bridges-layer');
  const disc = discOf(m);
  // No bridge outside the disc
  const layer = new BridgesLayer(fc.features.filter((f) => !disc || f.geometry.coordinates.every(([x, y]) => inDisc(disc, x, y))).map((f) => ({ kind: f.properties.kind, level: f.properties.level, structure: f.properties.structure, name: typeof f.properties.name === 'string' ? f.properties.name : null, coords: f.geometry.coordinates, ...idOf(f.properties) })), look, color);
  m.addLayer(layer, before);
  bridgesOf.set(m, layer);
}
