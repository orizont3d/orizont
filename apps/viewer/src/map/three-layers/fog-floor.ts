import { type Map as MLMap } from 'maplibre-gl';
import { cloudsOf, fogOf } from './chosen-edges';

import { terrainFloor } from '../terrain-floor';

export function fogFloor(m: MLMap) {
  const layer = fogOf.get(m), clouds = cloudsOf.get(m); if (!layer && !clouds) return;
  // While the terrain under the view is not loaded, the floor is unknown (not 0 m): the fog waits.
  const floor = terrainFloor(m);
  layer?.viewFloor(floor);
  if (floor === null) return;
  clouds?.setGround(floor);
}
