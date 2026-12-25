import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'edges', label: 'Building edges', params: [b('fx.edges.enabled', 'on'), c('fx.edges.color', 'colour'), n('fx.edges.opacity', 'opacity', 0, 1, 0.01)] };
