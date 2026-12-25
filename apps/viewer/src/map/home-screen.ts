// Maps currently showing the start screen: the city sky (fog by the hour) must not be applied to them. Its own small
// module (the entry's budget), so the start globe (map/home-globe.ts) loads only on the start screen.
import type { Map as MLMap } from 'maplibre-gl';
export const onHomeScreen = new WeakSet<MLMap>();
