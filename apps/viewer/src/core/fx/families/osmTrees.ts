import { b, n, type FxFamily } from '../params';

/** A few realistic trees at the OSM positions nearest the frame (map/osm-trees.ts). */
export const family: FxFamily = { id: 'osmTrees', label: 'Realistic trees at the OSM positions (a few)', params: [b('fx.osmTrees.enabled', 'on'), n('fx.osmTrees.max', 'most trees', 1, 40, 1), n('fx.osmTrees.radius', 'radius (m)', 30, 500, 10)] };
