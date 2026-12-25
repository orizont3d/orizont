import { type Map as MLMap } from 'maplibre-gl';
import { GREY, windowsOf } from './chosen-edges';
import { type Place, type Theme } from '../../core/types';
import { type OdModule } from '../../core/module';
import { fxOf } from '../../core/fx';
import { discFromFx } from '../../core/disc-clip';
import { sunAt } from '../atmosphere';
import { latest } from './road-effects';
import { sunLocal } from '../../core/ink';
import { litAltitude } from '../../core/light';
import { volumesOf } from './volumes';
import { facadesOf } from './facades';
import { roofsOf } from './roofs';

/** The buildings a maquette replaces, out of the module's extrusions and the lit windows. The module's layers are
 *  rebuilt with the style (a theme change, the tuning panel), so the filter is put back on every `styledata`. */
export const hidden = new WeakMap<MLMap, { ids: string[]; listener: () => void }>();
/** Buildings gone since the source was made, out of the same layers as the maquettes' (fx.demolished.ids); kept apart
 *  so either list can change without the other. */
const ownIds = new WeakMap<MLMap, string[]>(), goneIds = new WeakMap<MLMap, string[]>();
export function setDemolished(m: MLMap, ids: string[]) {
  if (JSON.stringify(goneIds.get(m) ?? []) === JSON.stringify(ids)) return;
  goneIds.set(m, ids);
  hideUnderMaquettes(m, ownIds.get(m) ?? []);
}
function hideUnderMaquettes(m: MLMap, own: string[]) {
  ownIds.set(m, own);
  const ids = [...own, ...(goneIds.get(m) ?? [])];
  const apply = () => {
    const h = hidden.get(m);
    if (!h || !h.ids.length || !m.getLayer('od:cladiri-3d')) return;
    const f = m.getFilter('od:cladiri-3d');
    if (JSON.stringify(f ?? null).includes(h.ids[0])) return;
    const out = ['!', ['in', ['get', 'id'], ['literal', h.ids]]];
    m.setFilter('od:cladiri-3d', (f ? ['all', f, out] : out) as never);
  };
  const was = hidden.get(m);
  if (!ids.length) {
    if (was) { m.off('styledata', was.listener); hidden.delete(m); }
    windowsOf.get(m)?.setHidden([]); volumesOf.get(m)?.setHidden([]); facadesOf.get(m)?.setHidden([]);
    return;
  }
  if (was) was.ids = ids;
  else { hidden.set(m, { ids, listener: apply }); m.on('styledata', apply); }
  windowsOf.get(m)?.setHidden(ids); volumesOf.get(m)?.setHidden(ids); facadesOf.get(m)?.setHidden(ids);
  apply();
}

/** The parts layer (`od:cladiri-3d-parts`) without the parts inside the replacing maquettes' outlines, put back on
 *  every `styledata` as the buildings' filter is. */
const partsHidden = new WeakMap<MLMap, () => void>();
function hidePartsUnder(m: MLMap, rings: [number, number][][]) {
  const apply = () => {
    if (!rings.length || !m.getLayer('od:cladiri-3d-parts')) return;
    const f = m.getFilter('od:cladiri-3d-parts');
    if (JSON.stringify(f ?? null).includes('"within"')) return;
    const out = ['!', ['within', { type: 'MultiPolygon', coordinates: rings.map((r) => [r]) }]];
    m.setFilter('od:cladiri-3d-parts', (f ? ['all', f, out] : out) as never);
  };
  const was = partsHidden.get(m);
  if (was) m.off('styledata', was);
  partsHidden.set(m, apply); m.on('styledata', apply);
  apply();
}

/** The landmarks' maquettes: while the buildings in 3D are on and fx.maquettes is; the extrusions of the buildings
 *  they replace are filtered out of the module's layer (and back in when off). */
export const maquettesOf = new WeakMap<MLMap, import('../../three/maquette-layer').MaquetteLayer>();
export async function setMaquettes(m: MLMap, place: Place, theme: Theme, modules: OdModule[], before?: string) {
  const fx = fxOf(theme);
  const want = fx.maquettes.enabled && modules.some((mod) => mod.id === 'cladiri-3d') && !!place.sources.buildings;
  const has = maquettesOf.get(m);
  if (!want) { if (has && m.getLayer('three:maquettes')) m.removeLayer('three:maquettes'); maquettesOf.delete(m); hideUnderMaquettes(m, []); return; }
  const look = { ramp: fx.ink.enabled || (fx.extrusion.mode === 'mono' || fx.extrusion.mode === 'grey') ? null : theme.palette.ramp, mono: fx.ink.enabled ? fx.ink.paper : (fx.extrusion.mode === 'grey' ? GREY : fx.extrusion.color) || theme.palette.ramp[theme.palette.ramp.length - 1], opacity: fx.extrusion.opacity, facade: !!fx.maquettes.facade, plaster: !!fx.maquettes.plaster, roof: fx.roofs.color || undefined, crowns: (fx.maquettes as { crowns?: Record<string, string> }).crowns, edges: (fx.maquettes as { edges?: Record<string, string> }).edges, show: (fx.maquettes as { show?: string[] }).show, walls: (fx.maquettes as { walls?: Record<string, string> }).walls, roofs: (fx.maquettes as { roofs?: Record<string, string> }).roofs, fit: fx.maquettes.fit ? fx.maquettes.fitMargin : 0, ...(discFromFx(fx) ? { disc: discFromFx(fx)! } : {}) };
  const { MaquetteLayer, maquettesOf: load } = await import('../../three/maquette-layer');
  const { outlineOf } = await import('../../three/maquettes');
  const { maquettesToUse } = await import('../../three/maquettes');
  const all = await load(place.id);
  // A building OSM maps in parts with heights keeps its parts; the maquette yields.
  const inParts = new Set(m.getSource('buildings') ? m.querySourceFeatures('buildings', { sourceLayer: 'buildings', filter: ['==', ['get', 'parts'], 1] as never }).map((f) => String(f.properties?.id)) : []);
  const list = maquettesToUse(all, (id) => inParts.has(id));
  if (!list.length || !m.getStyle()) return;
  hideUnderMaquettes(m, list.flatMap((q) => q.hide));
  // The OSM parts and roofs inside a replacing maquette's outline go
  // too (their ids are the parts', not the building's)
  const rings = list.filter((q) => q.hide.length).map((q) => outlineOf(q)).filter((r): r is [number, number][] => !!r);
  roofsOf.get(m)?.setHidden(rings);
  hidePartsUnder(m, rings);
  if (has) { has.setLook(look); if (!m.getLayer('three:maquettes')) m.addLayer(has, before); return; }
  if (maquettesOf.get(m)) return;
  const layer = new MaquetteLayer(list, look);
  const sun = sunAt(place, latest(m).time);
  layer.setSun(sunLocal(sun.azimuth, litAltitude(sun.altitude, fxOf(theme).light)));
  m.addLayer(layer, before);
  maquettesOf.set(m, layer);
}
