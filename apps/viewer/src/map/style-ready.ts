// The clip's ending turns the map to the globe and back (setProjection); called while the style is still loading (a
// theme change, a reload under the end card) MapLibre throws "Style is not done loading". The change waits for the
// style instead: tried again on the next styledata until it goes through. Any other error is thrown.
import type { Map as MLMap } from 'maplibre-gl';

export function whenStyleReady(m: Pick<MLMap, 'once'>, change: () => void): void {
  try {
    change();
  } catch (e) {
    if (!/Style is not done loading/.test(String(e instanceof Error ? e.message : e))) throw e;
    m.once('styledata', () => whenStyleReady(m, change));
  }
}
