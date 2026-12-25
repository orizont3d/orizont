import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { latest } from './road-effects';
import { wallClock } from '../../core/time';
import { wind10Now } from './wind10-now';
import { driftWind, petalEdge } from '../../core/petal-drift';
import { pointsOf, type FeatureLike } from '../../core/scene-trees';
import { WIND_FLOW, daytimeHours, dominantOf } from '../../core/wind-flow';
import { newRequest } from '../latest-request';

type PetalsLayer = import('../../three/leaves-layer').LeavesLayer | import('../../three/petals-drift-layer').PetalsDriftLayer;
type Drift = import('../../three/petals-drift-layer').PetalsDriftLayer;
const isDrift = (l: PetalsLayer): l is Drift => 'setSources' in l;

/** Petals from the smell module's flowering trees. Mode `fall`: the same layer as the leaves (mode petals). Mode
 *  `drift`: symbols for a light map (three/petals-drift-layer.ts), from the observed trees of the place's source. */
export const petalsOf = new WeakMap<MLMap, PetalsLayer>();
const driftKeys = new WeakMap<MLMap, string>();

const windOf = (place: Place, time?: string): [number, number] => {
  const w = wind10Now(place, time);
  return w ? [Math.sin(((w.from + 180) * Math.PI) / 180) * w.kmh / 3.6, Math.cos(((w.from + 180) * Math.PI) / 180) * w.kmh / 3.6] : [0, 0];
};

export async function setPetals(m: MLMap, place: Place, theme: Theme, before?: string) {
  const latestCall = newRequest(m, 'petals');
  const look = fxOf(theme).petals;
  let has = petalsOf.get(m);
  const off = () => { if (m.getLayer('three:petals')) m.removeLayer('three:petals'); petalsOf.delete(m); driftKeys.delete(m); has = undefined; };
  if (!look.enabled) { if (has) off(); return; }
  // The other mode's layer goes first: the two share the id.
  if (has && isDrift(has) !== (look.mode === 'drift')) off();
  const time = latest(m).time;
  const date = time ? time.slice(0, 10) : wallClock(new Date(), place.timezone).date;
  const wind = windOf(place, time);
  if (look.mode === 'drift') return setDrift(m, place, theme, look, date, wind, latestCall, before);
  if (has && !isDrift(has)) { has.setLook(look); has.setMoment(date, wind); if (!m.getLayer('three:petals')) m.addLayer(has, before); return; }
  const { LeavesLayer } = await import('../../three/leaves-layer');
  if (!latestCall() || petalsOf.get(m) || !m.getStyle()) return;
  const layer = new LeavesLayer(look, 'petals');
  layer.setMoment(date, wind);
  m.addLayer(layer, before);
  petalsOf.set(m, layer);
}

async function setDrift(m: MLMap, place: Place, theme: Theme, look: ReturnType<typeof fxOf>['petals'], date: string, wind: [number, number], latestCall: () => boolean, before?: string) {
  const tokens = ((theme.layers ?? {}) as { data?: Record<string, { fill?: string }> }).data;
  const color = look.color || tokens?.flowers?.fill || '#CC79A7';
  const ink = theme.ui?.['text-primary'] ?? theme.palette?.ink ?? '#161616';
  const edge = look.outline === 'none' ? '' : petalEdge(color, theme.palette?.bg ?? '#ffffff', ink, look.outline);
  const draw = { ...look, color, edge, minZoom: 13.5 };
  const key = `${place.id}|${look.source}|${look.windWindow}`;
  const has = petalsOf.get(m);
  if (has && isDrift(has) && driftKeys.get(m) === key) { has.setLook(draw); has.setMoment(date, wind); if (!m.getLayer('three:petals')) m.addLayer(has, before); return; }
  const src = place.sources?.[look.source] as { url?: string; kind?: string } | undefined;
  const [{ PetalsDriftLayer }, scene, flow] = await Promise.all([import('../../three/petals-drift-layer'), import('../scene-trees'), import('../wind-flow')]);
  if (!latestCall()) return;
  const [features, file] = await Promise.all([src?.url && src.kind === 'geojson' ? scene.sceneFeatures(src.url) : Promise.resolve([] as FeatureLike[]), look.windWindow ? flow.loadWindFlowFile(place.id, look.windWindow) : Promise.resolve(null)]);
  if (!m.getStyle()) return;
  // Only the latest request draws (a newer call on this map, or the map's current props, not this call's own
  // theme compared with itself).
  const cur = latest(m), now = fxOf(cur.theme ?? theme).petals;
  if (!latestCall() || !now.enabled || now.mode !== 'drift' || `${(cur.theme ? cur.place : place).id}|${now.source}|${now.windWindow}` !== key) return;
  // Only what a person recorded: the flowering trees with `how` observed, each with its own months.
  const seen = features.filter(scene.inProfile);
  const months = new Map(seen.filter((f) => f.geometry?.type === 'Point').map((f) => { const c = f.geometry!.coordinates as number[]; const mm = f.properties?.months; return [`${c[0].toFixed(6)},${c[1].toFixed(6)}`, Array.isArray(mm) ? (mm as number[]) : []] as const; }));
  const sources = pointsOf(seen, { family: 'flowers', how: 'observed' }).map(([lng, lat]) => ({ lng, lat, months: months.get(`${lng.toFixed(6)},${lat.toFixed(6)}`) ?? [] }));
  const season = dominantOf(daytimeHours(file, WIND_FLOW.dayFrom, WIND_FLOW.dayTo), WIND_FLOW.calmKmh);
  const old = petalsOf.get(m);
  if (old && m.getLayer('three:petals')) m.removeLayer('three:petals');
  const layer = new PetalsDriftLayer(draw);
  layer.setSources(sources);
  layer.setSeasonWind(driftWind(null, season).wind);
  layer.setMoment(date, wind);
  m.addLayer(layer, before);
  petalsOf.set(m, layer);
  driftKeys.set(m, key);
}
