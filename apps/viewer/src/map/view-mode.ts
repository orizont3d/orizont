// The map's side of a step's view (core/view-mode.ts): the modules' extruded layers scaled by the growth
// (their own height expression kept, put back whole at 1), the 3D terrain's exaggeration scaled the same; live the
// growth runs on the shared clock from the moment the scene is applied, in the export it is the frame's (setGrow);
// under reduced motion the final state at once. Loaded only for a story that asks for a view.
import type { Map as MLMap } from 'maplibre-gl';
import { fxOff } from './fx-off';
import { animSeconds, exporting } from '../core/anim-clock';
import type { OdModule } from '../core/module';
import { prefersReducedMotion } from '../core/motion';
import type { Place, Theme } from '../core/types';
import { growNow, onGrow, type Scene } from '../core/view-mode';
import { nextFrame } from './frame-cap';
import { terrainWanted } from './style-layers';

const heights = new WeakMap<MLMap, Map<string, unknown>>();
const runs = new WeakMap<MLMap, { stop: () => void }>();

function scale(m: MLMap, k: number) {
  const kept = heights.get(m) ?? new Map<string, unknown>();
  heights.set(m, kept);
  for (const l of m.getStyle().layers) {
    if (l.type !== 'fill-extrusion' || !l.id.startsWith('od:')) continue;
    const own = kept.get(l.id) ?? m.getPaintProperty(l.id, 'fill-extrusion-height');
    if (own === undefined) continue;
    kept.set(l.id, own);
    m.setPaintProperty(l.id, 'fill-extrusion-height', k >= 1 ? (own as never) : (['*', k, own] as never));
  }
  if (k >= 1) heights.delete(m);
}

/** The scene on the map; `undefined` = plain 3D, everything put back. */
export function applyScene(m: MLMap, scene: Scene | undefined, place: Place, theme: Theme, modules: OdModule[]) {
  runs.get(m)?.stop(); runs.delete(m);
  onGrow(null);
  if (!m.getStyle()) return;
  // the same terrain as the map's own (map/style-layers.ts terrainWanted: a module's, else the default relief), on the
  // terrain's own source, apart from the hillshade's
  const full = terrainWanted(m, place, theme, modules);
  const terrain = (k: number) => m.setTerrain(full && k > 0 && !fxOff('terrain') ? { ...full, exaggeration: full.exaggeration * k } : null);
  const show = (k: number) => { if (!m.getStyle()) return; scale(m, k); terrain(scene?.view === '3d' ? k : 0); };
  if (!scene || (scene.view === '3d' && !scene.grow)) { scale(m, 1); terrain(1); return; }
  if (scene.view === '2d') { show(0); return; }
  onGrow(show);
  if (!scene.grow) { show(1); return; }
  if (exporting()) { show(growNow() ?? 1); return; }
  if (prefersReducedMotion()) { show(1); return; }
  const t0 = animSeconds();
  let raf = 0, done = false;
  const tick = () => {
    const u = Math.min(1, (animSeconds() - t0) / scene.grow);
    show(1 - (1 - u) * (1 - u));
    if (u < 1) { raf = requestAnimationFrame(tick); nextFrame(m); } else done = true;
  };
  tick();
  runs.set(m, { stop: () => { if (!done) cancelAnimationFrame(raf); done = true; } });
}
