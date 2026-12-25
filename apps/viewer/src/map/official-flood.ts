// The map's side of fx.officialFlood (core/official-flood.ts). The module `inundatii-oficiale` draws the three
// official extents; a story step shows one of them, or one after the other on the clip's clock. Only the opacity of
// the module's own layers changes (its fills and its outlines, per return period); no geometry is made here. The
// outline of the shown scenario is kept over the realistic water (three:reflections), so the official limit is read.
import type { Map as MLMap } from 'maplibre-gl';
import { fxOf } from '../core/fx';
import { modules } from '../core/modules';
import { FLOOD_MODULE, RETURN_PERIODS, RISE_DEPTH_M, officialFloodClock, onOfficialFloodClock, riseAt, sharesAt, type OfficialFloodLook } from '../core/official-flood';
import { prefersReducedMotion } from '../core/motion';
import type { Theme } from '../core/types';

const fillId = (rp: number) => `od:${FLOOD_MODULE}-${rp}`, edgeId = (rp: number) => `od:${FLOOD_MODULE}-margine-${rp}`, riseId = (rp: number) => `od:${FLOOD_MODULE}-urcare-${rp}`;
/** The extrusion's height: the official class's height (RISE_DEPTH_M by `band`) times the share risen. */
const riseHeight = (k: number) => ['*', k, ['match', ['get', 'band'], ...RISE_DEPTH_M.slice(0, 4).flatMap((h, b) => [b, h]), RISE_DEPTH_M[4]]];
const state = new WeakMap<MLMap, { look: OfficialFloodLook; base: Map<string, number>; touched: boolean }>();

function apply(m: MLMap, t: number | null) {
  const s = state.get(m);
  if (!s || !m.getStyle()) return;
  const on = s.look.enabled;
  if (!on && !s.touched) return;
  const shares = on ? sharesAt(s.look, prefersReducedMotion() ? null : t) : { 10: 1, 100: 1, 1000: 1 };
  for (const rp of RETURN_PERIODS) {
    for (const [id, prop, k] of [[fillId(rp), 'fill-opacity', on ? s.look.fill : 1], [edgeId(rp), 'line-opacity', on ? s.look.edge : 1]] as const) {
      if (!m.getLayer(id)) continue;
      const base = s.base.get(id) ?? 1, v = Math.min(1, base * k * shares[rp]);
      if (m.getPaintProperty(id, prop) === v) continue;
      // The cross-fade is the clip clock's own (sharesAt): the map's 300 ms paint transition runs on the wall clock.
      m.setPaintProperty(id, `${prop}-transition` as never, { duration: 0, delay: 0 } as never);
      m.setPaintProperty(id, prop, v);
    }
  }
  // B8b: the rising water, each scenario in its own share (the cross-fade) and risen as far as its clock says.
  const rise = on ? s.look.rise : 0, up = riseAt(s.look, prefersReducedMotion() ? null : t);
  for (const rp of RETURN_PERIODS) {
    const id = riseId(rp);
    if (!m.getLayer(id)) continue;
    const op = Math.min(1, rise * shares[rp]), h = Math.round(up[rp] * Math.max(0, s.look.riseScale ?? 1) * 1000) / 1000;
    if (m.getPaintProperty(id, 'fill-extrusion-opacity') !== op) {
      m.setPaintProperty(id, 'fill-extrusion-opacity-transition' as never, { duration: 0, delay: 0 } as never);
      m.setPaintProperty(id, 'fill-extrusion-opacity', op);
    }
    const key = `${id}|h`;
    if (s.base.get(key) !== h) { s.base.set(key, h); m.setPaintProperty(id, 'fill-extrusion-height-transition' as never, { duration: 0, delay: 0 } as never); m.setPaintProperty(id, 'fill-extrusion-height', riseHeight(h) as never); }
  }
  s.touched = on;
}

/** Applied with the step's look, beside the water's layer (map/three-layers/reflections.ts): the opacities the module
 *  declares are the base. Nothing to do on a map that never showed the official layer. */
export function setOfficialFlood(m: MLMap, theme: Theme, before?: string) {
  const look = fxOf(theme).officialFlood, mod = modules[FLOOD_MODULE];
  if (!look.enabled && !state.has(m)) return;
  const base = new Map<string, number>();
  for (const l of mod?.layers(theme) ?? []) {
    const p = l.paint as Record<string, unknown> | undefined, v = p?.['fill-opacity'] ?? p?.['line-opacity'];
    if (typeof v === 'number') base.set(`od:${l.id}`, v);
  }
  // The module's layers may be added after this runs (a step that brings the layer in): applied again whenever the
  // style changes, so a scenario the step does not show never appears at its full opacity (apply sets nothing twice).
  if (!state.has(m)) m.on('styledata', () => apply(m, officialFloodClock()));
  state.set(m, { look, base, touched: state.get(m)?.touched ?? false });
  onOfficialFloodClock((t) => apply(m, t));
  apply(m, officialFloodClock());
  raiseOfficialEdges(m, before);
}

/** The outlines of the official extents over the realistic water's layer (both sit under the labels). */
export function raiseOfficialEdges(m: MLMap, before?: string) {
  for (const rp of RETURN_PERIODS) if (m.getLayer(edgeId(rp)) && (!before || m.getLayer(before))) m.moveLayer(edgeId(rp), before);
}
