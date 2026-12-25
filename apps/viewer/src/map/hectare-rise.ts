// The GHSL hectares rising epoch by epoch, as columns (three/hectare-rise-layer.ts) over the flat cells of the
// growth module, which step aside while the columns draw. The run's timing from core/hectare-rise.ts on the epochs
// of the module and the manifest's built hectares per epoch; on the clip's clock frame by frame (the Play preview
// and the export, video-timeline.ts hectareRiseAt), live on the browser's (from the look's arrival, so the same
// twice); under reduced motion the final state at once. Fallback (no column layer): the flat cells, cut at the
// epoch rising, on the same clock. Loaded only when a step asks for it.
import type { Map as MLMap } from 'maplibre-gl';
import { animSeconds, exporting } from '../core/anim-clock';
import { dataUrl } from '@orizont3d/data/data';
import { fxOf } from '../core/fx';
import { focusNow } from '../core/line-focus';
import { liteOn } from '../core/lite-mode';
import { cellStart, cutClock, groupEpochs, liftAt, columnHeight, epochHectares, epochNow, hectareRiseNow, onHectareRise, riseEnd, riseSchedule, stepColour } from '../core/hectare-rise';
import { sunLocal } from '../core/ink';
import type { Manifest } from '@orizont3d/data/manifest';
import { modules } from '../core/modules';
import { prefersReducedMotion } from '../core/motion';
import type { Place, Theme } from '../core/types';
import { nextFrame } from './frame-cap';

const ID = 'three:hectare-rise', FLAT = ['od:crestere', 'od:crestere-nou'];
type Layer = import('../three/hectare-rise-layer').HectareRiseLayer;
const layers = new WeakMap<MLMap, Layer>();
const runs = new WeakMap<MLMap, () => void>();
const tokens = new WeakMap<MLMap, object>();
const manifests = new Map<string, Promise<Manifest | null>>();
const manifestOf = (place: Place) => {
  let p = manifests.get(place.id);
  if (!p) { p = fetch(dataUrl(`data/${place.id}/manifest.json`)).then((r) => (r.ok ? r.json() as Promise<Manifest> : null)).catch(() => null); manifests.set(place.id, p); }
  return p;
};

const cut = new WeakSet<MLMap>();
function flat(m: MLMap, shown: boolean, filter?: unknown) {
  for (const id of FLAT) if (m.getLayer(id)) {
    m.setLayoutProperty(id, 'visibility', shown ? 'visible' : 'none');
    if (filter !== undefined && id === FLAT[0]) { m.setFilter(id, filter as never); cut.add(m); }
  }
}
/** The flat cells as the module draws them again (the fallback's cut taken off; the step's epoch is set by the map). */
function restore(m: MLMap) {
  flat(m, true);
  if (cut.has(m) && m.getLayer(FLAT[0])) m.setFilter(FLAT[0], null);
  cut.delete(m);
}
function drop(m: MLMap) {
  runs.get(m)?.(); runs.delete(m);
  onHectareRise(null);
  if (m.getLayer(ID)) m.removeLayer(ID);
  layers.delete(m);
}

export async function setHectareRise(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).hectareRise;
  const token = {};
  tokens.set(m, token);
  runs.get(m)?.(); runs.delete(m);
  const grower = modules.crestere;
  const source = m.getLayer(FLAT[0])?.source;
  if (!look.enabled || !grower?.epochs || !source) { const had = !!m.getLayer(ID) || cut.has(m); drop(m); if (had) restore(m); return; }
  const manifest = await manifestOf(place);
  if (tokens.get(m) !== token) return;
  // The epochs as the look's groups (one wave a class); a cell runs with its group, keeps its own colour.
  const g = groupEpochs(grower.epochs.values, epochHectares(manifest?.growth?.series?.find((x) => x.id === 'built_ha_by_epoch')), look.groups);
  const epochs = g.epochs;
  const schedule = riseSchedule(look, epochs, g.ha);
  const paint = (grower.layers(theme)[0] as { paint?: Record<string, unknown> }).paint?.['fill-color'];
  const plan = (id: string, own: number, front?: number) => {
    const epoch = g.of(own);
    const start = cellStart(id, epoch, schedule, look, front);
    const slot = schedule.find((x) => x.epoch === epoch), timed = slot && Number.isFinite(slot.start);
    const later = timed ? schedule.filter((x) => Number.isFinite(x.start) && x.start > slot!.start).map((x) => x.start) : [];
    const until = timed ? (later.length ? Math.min(...later) : 1e6) : -1e6;
    return start === Infinity ? null : { start, height: columnHeight(epoch, epochs, look), color: stepColour(paint, own) ?? theme.palette.accent, until, floor: slot ? slot.start : -Infinity };
  };
  let layer = layers.get(m) ?? null;
  try {
    // The flat map has no columns; the run goes on with the flat cells below, on the same clock.
    if (liteOn()) throw new Error('2D');
    if (layer) layer.setLook(plan, look);
    else {
      const { HectareRiseLayer } = await import('../three/hectare-rise-layer');
      if (tokens.get(m) !== token || !m.getStyle()) return;
      layer = new HectareRiseLayer(source, plan, look);
      m.addLayer(layer, before && m.getLayer(before) ? before : undefined);
      layers.set(m, layer);
    }
    // The walls lit from the north-west at 45 degrees, the classic hillshade's light: the same on every render.
    layer.setSun(sunLocal(315, 45));
  } catch { if (m.getLayer(ID)) m.removeLayer(ID); layers.delete(m); layer = null; }
  // The pulse's sinking (`down`) counted in the run's end: the last columns back on the floor before it stops.
  // 'water': the small wave (a fifth of `rise`) and the halo's fade counted in too, so the live clock runs them out.
  const end = riseEnd(schedule, look) + (look.down > 0 ? look.down : 0) + (look.grow === 'water' ? 0.2 * look.rise + Math.max(0, look.halo) : 0);
  const upTo = look.upTo > 0 ? look.upTo : Infinity;
  // The match cut: inside its window the run's clock before its start (only the standing epochs), else as asked.
  const cutAt = (s: number) => cutClock(s, look.cut);
  const show = (s0: number) => {
    const s = cutAt(s0);
    // The columns once built; until their tiles are in, the flat cells (else the map shows nothing).
    const columns = layer?.ok && layer.built ? layer : null;
    if (columns) {
      columns.setTime(s); columns.setLift(liftAt(s0, look));
      // The focus eases in over the step's first second and steps aside inside the cut; one hectare outlined
      // (core/line-focus.ts, the clip's spotlight) dims every cell to 40 %.
      const cell = focusNow()?.cell ?? 0;
      columns.setFocus(look.focusAfter > 0 && s === s0 ? Math.min(1, Math.max(0, s0)) : 0, 1 - 0.6 * cell);
      // The cells hidden while the rings stand in their place, in as they go.
      const fn = focusNow();
      columns.setShown(fn?.cells ?? 1);
      flat(m, false); return;
    }
    // The flat cells instead, cut at the epoch rising (and at the step's own epoch).
    const e = Math.min(epochNow(s, schedule) ?? -Infinity, upTo);
    flat(m, true, Number.isFinite(e) ? ['any', ['!', ['has', 'epoch']], ['<=', ['get', 'epoch'], e]] : ['==', ['get', 'epoch'], -1]);
  };
  const still = prefersReducedMotion() && !exporting();
  layer?.setCalm(still);
  let last = end;
  onHectareRise((s) => { last = still ? end : s; show(last); });
  // A layer that fails on its first frames hands over to the flat cells at the moment shown.
  if (layer) layer.onFail = () => show(last);
  if (exporting()) { show(last = hectareRiseNow() ?? end); return; }
  if (still || !(look.seconds > 0)) { show(end); return; }
  const t0 = animSeconds();
  let raf = 0, done = false;
  const tick = () => {
    if (done) return;
    // The Play preview drives it on the clip's clock (and holds it when paused), as the export does.
    const s = last = hectareRiseNow() ?? animSeconds() - t0;
    show(s);
    if (s < end) { raf = requestAnimationFrame(tick); nextFrame(m); } else done = true;
  };
  tick();
  runs.set(m, () => { if (!done) cancelAnimationFrame(raf); done = true; });
}
