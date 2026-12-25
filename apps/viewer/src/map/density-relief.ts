// The places' density relief on the map (three/density-relief-layer.ts), loaded only when a step asks for it
// (fx.densityRelief.enabled) and the place has the grid. On the clip's clock frame by frame (the Play preview and
// the export, video-timeline.ts densityAt), live on the browser's from the step's arrival; under reduced motion the
// risen relief with its lines at once.
import type { Map as MLMap } from 'maplibre-gl';
import { animSeconds, exporting } from '../core/anim-clock';
import { dataUrl } from '@orizont3d/data/data';
import { densityEnd, densityNow, densityState, lookForGrid, onDensity, type DensityGrid } from '../core/density-relief';
import { fxOf } from '../core/fx';
import { prefersReducedMotion } from '../core/motion';
import type { Place, Theme } from '../core/types';
import { nextFrame } from './frame-cap';

const ID = 'three:density-relief';
type Layer = import('../three/density-relief-layer').DensityReliefLayer;
const layers = new WeakMap<MLMap, Layer>();
const runs = new WeakMap<MLMap, () => void>();
const tokens = new WeakMap<MLMap, object>();
const grids = new Map<string, Promise<DensityGrid | null>>();
const gridOf = (place: Place) => {
  let p = grids.get(place.id);
  if (!p) { p = fetch(dataUrl(`data/${place.id}/density-grid.json`)).then((r) => (r.ok ? r.json() as Promise<DensityGrid> : null)).catch(() => null); grids.set(place.id, p); }
  return p;
};

function drop(m: MLMap) {
  runs.get(m)?.(); runs.delete(m);
  onDensity(null);
  if (m.getLayer(ID)) m.removeLayer(ID);
  layers.delete(m);
}

export async function setDensityRelief(m: MLMap, place: Place, theme: Theme, before?: string) {
  let look = fxOf(theme).densityRelief;
  const token = {};
  tokens.set(m, token);
  runs.get(m)?.(); runs.delete(m);
  if (!look.enabled) { drop(m); return; }
  const grid = await gridOf(place);
  if (tokens.get(m) !== token) return;
  // One line in the console, so a relief that does not show can be told apart from one that is not there.
  console.info(`density relief: ${place.id}, grid ${grid ? `${grid.cols}x${grid.rows}, max ${grid.max}` : 'MISSING'}, height ${look.height} m, projection ${m.getProjection?.()?.type ?? 'mercator'}`);
  if (!grid) { drop(m); return; }
  look = lookForGrid(look, grid);
  let layer = layers.get(m) ?? null;
  try {
    if (layer) layer.setLook(look);
    else {
      const { DensityReliefLayer } = await import('../three/density-relief-layer');
      if (tokens.get(m) !== token || !m.getStyle()) return;
      const dark = theme.mode === 'dark';
      layer = new DensityReliefLayer(grid, look, dark ? undefined : { low: '#c9d8ee', mid: '#b7791f', high: '#8b5a00', line: '#1b2430' });
      m.addLayer(layer, before && m.getLayer(before) ? before : undefined);
      layers.set(m, layer);
    }
  } catch { drop(m); return; }
  const end = densityEnd(look);
  const show = (u: number) => layer!.set(densityState(u, look));
  const still = prefersReducedMotion() && !exporting();
  onDensity((u) => show(still ? end : u));
  if (exporting()) { show(densityNow() ?? end); return; }
  if (still) { show(end); return; }
  const t0 = animSeconds();
  let raf = 0, done = false;
  const tick = () => {
    if (done) return;
    // The Play preview drives it on the clip's clock (and holds it when paused), as the export does.
    const u = densityNow() ?? animSeconds() - t0;
    show(u);
    if (densityNow() !== null || u < end) { raf = requestAnimationFrame(tick); nextFrame(m); } else done = true;
  };
  tick();
  runs.set(m, () => { if (!done) cancelAnimationFrame(raf); done = true; });
}
