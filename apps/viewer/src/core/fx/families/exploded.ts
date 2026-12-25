import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'exploded', label: 'The city in layers', params: [
    b('fx.exploded.enabled', 'on'), n('fx.exploded.gap', 'height between sheets m', 20, 600, 10), n('fx.exploded.size', 'square km', 0.4, 5, 0.1),
    n('fx.exploded.cycle', 'cycle s (0 = stay apart)', 0, 30, 1), n('fx.exploded.plate', 'glass pane', 0, 0.6, 0.02), b('fx.exploded.labels', 'labels'),
  ] };
