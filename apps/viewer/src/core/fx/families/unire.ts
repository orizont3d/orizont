import { b, n, type FxFamily } from '../params';

export const family: FxFamily = { id: 'unire', label: 'The lands, their borders, the cities', params: [b('fx.unire.enabled', 'on'), n('fx.unire.fade', 'colour wash scale', 0, 1, 0.05), n('fx.unire.cities', 'cities lit (0-1)', 0, 1, 0.01), n('fx.unire.edges', 'outer edges', 0, 1, 0.05)] };
