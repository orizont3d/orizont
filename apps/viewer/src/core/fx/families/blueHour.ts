import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'blueHour', label: 'Blue hour: tower tops still in the sun', params: [b('fx.blueHour.enabled', 'on'), c('fx.blueHour.color', 'warm light'), n('fx.blueHour.maxDepth', 'sun at most this deep (deg)', 1, 8, 0.5)] };
