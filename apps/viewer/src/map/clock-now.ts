// The clock last set on a map (style-layers applyTime), in Play and in the export alike; the sun shadows read it, so
// the video's shadows follow the clip's clock.
import type { Map as MLMap } from 'maplibre-gl';

export const clockNow = new WeakMap<MLMap, string>();
