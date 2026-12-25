import { n, c, b, sel, type FxFamily } from '../params';

export const family: FxFamily = { id: 'crows', label: 'Crows at dusk', params: [b('fx.crows.enabled', 'on'), n('fx.crows.count', 'birds', 40, 600, 20), sel('fx.crows.anchors', 'drawn to', ['gbif-a', 'gbif-b', 'none']), n('fx.crows.minHeight', 'band from (m)', 10, 200, 5), n('fx.crows.maxHeight', 'band to (m)', 40, 400, 10), c('fx.crows.color', 'colour')] };
