import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'tear', label: 'Torn paper', params: [
    b('fx.tear.enabled', 'on'), n('fx.tear.delay', 'starts after s', 0, 5, 0.1), n('fx.tear.open', 'opens in s', 0.5, 12, 0.1), n('fx.tear.widest', 'widest (share of half-diagonal)', 0.2, 1.6, 0.05),
    n('fx.tear.cx', 'centre x', 0, 1, 0.01), n('fx.tear.cy', 'centre y', 0, 1, 0.01), n('fx.tear.rough', 'ragged edge', 0, 1, 0.05),
    c('fx.tear.paper', 'paper (empty = theme background)'), n('fx.tear.fibres', 'fibres', 0, 1, 0.05), n('fx.tear.shadow', 'shadow on the city', 0, 1, 0.05), n('fx.tear.seed', 'tear shape', 1, 99, 1),
  ] };
