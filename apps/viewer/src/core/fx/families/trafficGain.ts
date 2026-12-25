import { n, type FxFamily } from '../params';

export const family: FxFamily = { id: 'trafficGain', label: 'Traffic streams of light: intensity', params: [n('fx.trafficGain', 'intensity (1 = as drawn)', 0, 1.5, 0.05)] };
