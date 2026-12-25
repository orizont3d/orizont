import { n, type FxFamily } from '../params';

export const family: FxFamily = { id: 'relief', label: 'Relief', params: [n('fx.hillshade.exaggeration', 'hillshade', 0, 1, 0.01), n('fx.hillshade.lowSunBoost', 'low sun boost', 0, 1, 0.01)] };
