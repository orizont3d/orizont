import { b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'furniture', label: 'Street furniture from OSM', params: [b('fx.furniture', 'benches, baskets, signals, hydrants (mapped only)'), b('fx.crossings', 'zebra crossings (marked in OSM only)')] };
