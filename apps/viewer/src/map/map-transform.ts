// MapLibre 6.13 keeps the camera outside the map: `map.transform` no longer exists, the transform is the camera's
// (`map._camera.transform`, declared in maplibre-gl.d.ts). Every read of the map's transform goes through here, typed
// on MapLibre's own declaration, so that the type check fails if MapLibre moves it again instead of the page reading undefined.
import type { Map as MLMap } from 'maplibre-gl';

/** The transform the map draws with now (its pixel matrix, the camera's place). */
export const mapTransform = (m: MLMap) => m._camera.transform;
