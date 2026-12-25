import { type Map as MLMap } from 'maplibre-gl';

/** The 3D layers in their order: city, vehicle, fog, bloom, then the labels. */
export function orderThree(m: MLMap, before?: string) {
  for (const id of ['three:trails', 'three:arcs', 'three:clouds', 'three:height-fog', 'three:bloom']) if (m.getLayer(id)) m.moveLayer(id, before);
}
