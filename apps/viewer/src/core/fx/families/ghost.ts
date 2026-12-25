import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'ghost', label: 'Ghost buildings', params: [
    b('fx.ghost.enabled', 'on'), n('fx.ghost.height', 'ghost height m', 3, 40, 1), n('fx.ghost.wallOpacity', 'wall opacity', 0, 1, 0.02),
    n('fx.ghost.edgeOpacity', 'footprint line opacity', 0, 1, 0.05), c('fx.ghost.color', 'colour (empty = unknown colour)'),
  ] };
