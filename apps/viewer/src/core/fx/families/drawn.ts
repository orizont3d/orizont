import { n, c, b, sel, type FxFamily } from '../params';

export const family: FxFamily = { id: 'drawn', label: 'Drawn paper', params: [
    b('fx.drawn.enabled', 'on'), c('fx.drawn.paper', 'paper (empty = theme background)'), n('fx.drawn.fibres', 'fibres', 0, 1, 0.05), n('fx.drawn.sheet', 'sheet opacity over the map', 0, 1, 0.05),
    n('fx.drawn.cx', 'start x', 0, 1, 0.01), n('fx.drawn.cy', 'start y', 0, 1, 0.01), sel('fx.drawn.order', 'pen order', ['streets', 'distance', 'year']), n('fx.drawn.delay', 'starts after s', 0, 5, 0.1),
    n('fx.drawn.inkTime', 'ink pass s', 0.5, 8, 0.1), n('fx.drawn.settle', 'ink settles s', 0, 2, 0.1), n('fx.drawn.washTime', 'washes spread s', 0.5, 10, 0.1), n('fx.drawn.dry', 'a wash dries s', 0, 3, 0.1),
    n('fx.drawn.stagger', 'per building stagger', 0, 0.5, 0.01), n('fx.drawn.rag', 'ragged wash edge px', 0, 12, 0.5), n('fx.drawn.rim', 'wet rim darkening', 0, 1, 0.02), n('fx.drawn.rimPx', 'wet rim width', 0, 10, 0.5),
    n('fx.drawn.wet', 'wet darkening', 0, 1, 0.05), c('fx.drawn.inkColor', 'ink'), n('fx.drawn.line', 'line width', 0.3, 4, 0.1), n('fx.drawn.washOpacity', 'wash opacity', 0, 1, 0.05),
    n('fx.drawn.wobble', 'hand wobble px', 0, 4, 0.1), n('fx.drawn.grain', 'wash granulation', 0, 1, 0.05), n('fx.drawn.pool', 'pigment pooling at edges', 0, 1, 0.05), n('fx.drawn.treeInk', 'tree outlines strength', 0, 1, 0.05), n('fx.drawn.treeCrowd', 'tree outlines fade where trees crowd', 0, 1, 0.05),
    n('fx.drawn.vignette', 'fades into paper at (share of height, 0 = off)', 0, 2, 0.05),
  ] };
