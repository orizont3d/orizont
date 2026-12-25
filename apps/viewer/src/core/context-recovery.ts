// MapLibre gives the WebGL context back after a loss (`webglcontextrestored`) but cannot restore custom layers, and
// the app keeps its per-map registries (cloudsOf, windowsOf...) pointing at the dead ones, so the Three layers never
// came back. On a restore the map is mounted again from scratch (a new `key` on MapView): a new map object, empty
// registries, the current step's look rebuilt from the state as on a first load. After MAX_RESTORES in one visit the
// map stays down with the reload notice (a card that keeps losing it would loop).
import type { Map as MLMap } from 'maplibre-gl';

export const MAX_RESTORES = 3;

export interface ContextState {
  /** The context is gone: the notice over the map (MapLost) shows. */
  lost: boolean;
  /** MapView's key: one more per restore, so the map is built again. */
  epoch: number;
  restores: number;
}
export type ContextEvent = 'lost' | 'restored';

export const initialContext: ContextState = { lost: false, epoch: 0, restores: 0 };

export function contextReducer(s: ContextState, e: ContextEvent): ContextState {
  if (e === 'lost') return s.lost ? s : { ...s, lost: true };
  if (!s.lost) return s;
  if (s.restores >= MAX_RESTORES) return s;
  return { lost: false, epoch: s.epoch + 1, restores: s.restores + 1 };
}

/** Listens to the map's own context events; returns the way to stop. */
export function watchContext(m: Pick<MLMap, 'on' | 'off'>, send: (e: ContextEvent) => void): () => void {
  const lost = () => send('lost'), restored = () => send('restored');
  m.on('webglcontextlost', lost);
  m.on('webglcontextrestored', restored);
  return () => { m.off('webglcontextlost', lost); m.off('webglcontextrestored', restored); };
}
