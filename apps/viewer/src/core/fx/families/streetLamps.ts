import { n, b, sel, type FxFamily } from '../params';

export const family: FxFamily = { id: 'streetLamps', label: 'Street lamps from OSM', params: [b('fx.streetLamps.enabled', 'on'), sel('fx.streetLamps.source', 'lamps: OSM (mapped) or uniform (illustrative)', ['osm', 'uniform']), n('fx.streetLamps.spacing', 'uniform: every (m)', 15, 80, 1), n('fx.streetLamps.scale', 'size', 0.5, 2, 0.05), n('fx.streetLamps.glow', 'glow at night', 0, 2, 0.05)] };
