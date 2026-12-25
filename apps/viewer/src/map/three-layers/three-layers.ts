import { perfOn } from '../../core/perf';
import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { type OdModule } from '../../core/module';
import { chainThreeLayers } from './wire-later';
import { latestChainDone, queueChain } from './chain-queue';
import { fxOf } from '../../core/fx';

import { firstLabel } from '../streets';
import { latest } from './road-effects';
import { noteFxTheme } from '../../core/quake-pulses';
import { liteOn } from '../../core/lite-mode';
import { LITE_CHAIN_MODULES } from '../../core/lite-fx';

/** The chains of Three layers set on a map run one after the other, an older one stopping at its next link once a newer
 *  one is asked for (map/three-layers/chain-queue.ts). The export waits for the latest before it draws a step: the
 *  promise settles once the latest chain asked for, even one asked for while it waits, has mounted all. */
export const threeLayersReady = (m: MLMap): Promise<void> => latestChainDone(m);

export function setThreeLayers(m: MLMap, place: Place, theme: Theme, modules: OdModule[]) {
  // On the flat map only the modules whose part of the chain is plain MapLibre keep it; the others' Three.js layers
  // (volumes, roofs, facades, trails, arcs) are not even loaded. Back in 3D the look's change sets them again.
  if (liteOn()) modules = modules.filter((mod) => (LITE_CHAIN_MODULES as readonly string[]).includes(mod.id));
  // With &perf=1 each chain asked for says what it was given, so a chain with the wrong look shows in the console.
  if (perfOn()) {
    const f = fxOf(theme) as unknown as Record<string, { enabled?: boolean } | undefined>;
    console.info(`three chain: asked (${theme.id}, zoom ${m.getZoom().toFixed(1)}): waterMirror ${f.waterMirror?.enabled}, osmTrees ${f.osmTrees?.enabled}, scaleFigure ${f.scaleFigure?.enabled}, floodSceneHit ${f.floodSceneHit?.enabled}, modules ${modules.map((x) => x.id).join('/')}`);
  }
  noteFxTheme(m, theme);   // the hazards' clock reads the theme's fx
  return queueChain(m, (live) => chainThreeLayers(m, place, theme, modules, live)
    // The sunrise front last (map/sunrise-front.ts, fx.sunriseFront), under the day's data layers.
    .then(() => (fxOf(theme).sunriseFront.enabled || m.getLayer('fx:sunrise-front') ? import('../sunrise-front').then((x) => x.setSunriseFront(m, place, theme, () => latest(m).time, firstLabel(m))) : undefined)).done);
}
