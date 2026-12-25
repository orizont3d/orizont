import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'floodlit', label: 'Buildings really floodlit', params: [b('fx.floodlit.enabled', 'on'), c('fx.floodlit.color', 'cold light'), n('fx.floodlit.intensity', 'intensity', 0, 1.5, 0.05)] };
