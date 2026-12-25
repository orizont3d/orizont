import { n, c, type FxFamily } from '../params';

export const family: FxFamily = { id: 'arcs', label: 'Arcs', params: [
    n('fx.arcs.height', 'top as share of length', 0, 0.5, 0.01), n('fx.arcs.period', 's per 1000 km', 1, 30, 0.5), n('fx.arcs.tail', 'head tail (share)', 0.02, 0.6, 0.01),
    n('fx.arcs.base', 'arc opacity', 0, 1, 0.05), n('fx.arcs.width', 'busiest route width px', 1, 12, 0.5), c('fx.arcs.color', 'arc (empty = accent)'), c('fx.arcs.headColor', 'head (empty = theme sun)'),
  ] };
