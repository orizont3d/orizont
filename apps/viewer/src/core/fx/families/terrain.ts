import { n, type FxFamily } from '../params';

export const family: FxFamily = { id: 'terrain', label: 'Terrain 3D', params: [n('fx.terrain.exaggeration', 'exaggeration x', 0, 3, 0.05), n('fx.terrain.maxzoom', 'coarser DEM: max zoom (0 = the source\'s own)', 0, 15, 1)] };
