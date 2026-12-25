import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { latest } from './road-effects';
import { wallClock } from '../../core/time';
import { cloudLookAt } from './real-weather-flags';
import { osmTreePositions, readTreePoints, type OsmTreesLook } from '../osm-trees';
import type { LeavesSeason } from '../../core/leaves';

/** Autumn leaves and bare branches: while fx.leaves is on, around the trees layer's points (or, with
 *  fx.leaves.from 'osmTrees', the realistic OSM trees' positions), by the clock's season or the step's
 *  (fx.leaves.season, else fx.seasonTrees.season); the layer is added once and only its look changes per step; the wind near the ground is a third of the clouds' (the real one when fx.clouds.source is real). */
export const leavesOf = new WeakMap<MLMap, import('../../three/leaves-layer').LeavesLayer>();
export async function setLeaves(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).leaves;
  const has = leavesOf.get(m);
  if (!look.enabled) { if (has && m.getLayer('three:leaves')) m.removeLayer('three:leaves'); leavesOf.delete(m); return; }
  const time = latest(m).time;
  const date = time ? time.slice(0, 10) : wallClock(new Date(), place.timezone).date;
  const c = cloudLookAt(theme, place, time);
  const w = (c.wind * Math.PI) / 180;
  const wind: [number, number] = [Math.sin(w) * c.drift, Math.cos(w) * c.drift];
  // The trees are the realistic OSM trees' positions; the season the step asks (fx.seasonTrees) decides.
  const f = fxOf(theme) as unknown as { osmTrees?: OsmTreesLook; seasonTrees?: { enabled?: boolean; season?: LeavesSeason } };
  let trees: [number, number][] | null = null;
  if (look.from === 'osmTrees') {
    const o = f.osmTrees, url = place.sources?.trees?.url;
    const at: [number, number] = o?.at ?? [m.getCenter().lng, m.getCenter().lat];
    trees = o?.enabled && url ? osmTreePositions(await readTreePoints(url, at, o.radius), at, o) : [];
    if (!m.getStyle()) return;
  }
  const season = f.seasonTrees?.enabled ? f.seasonTrees.season : undefined;
  if (has) { has.setSource(trees, season); has.setLook(look); has.setMoment(date, wind); if (!m.getLayer('three:leaves')) m.addLayer(has, before); return; }
  const { LeavesLayer } = await import('../../three/leaves-layer');
  if (leavesOf.get(m) || !m.getStyle()) return;
  const layer = new LeavesLayer(look);
  layer.setSource(trees, season);
  layer.setMoment(date, wind);
  m.addLayer(layer, before);
  leavesOf.set(m, layer);
}
