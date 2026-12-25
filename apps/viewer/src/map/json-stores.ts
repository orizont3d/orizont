// The per-map stores of the JSON sources and of the trails layer (M4): tiny, so the map can hold them statically while
// the loader (json-sources.ts) and the layer load only with the first flights module.
import type { Map as MLMap } from 'maplibre-gl';
import type { FlightsDay, FlightsIndex } from '../core/flights';
import type { TrailsLayer } from '../three/trails-layer';

export const jsonOf = new WeakMap<MLMap, Map<string, { index: FlightsIndex | null; days: Map<string, FlightsDay>; shown?: string; loading?: string }>>();
export const trailsOf = new WeakMap<MLMap, TrailsLayer>();
