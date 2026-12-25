import { n, c, b, sel, type FxFamily } from '../params';

export const family: FxFamily = { id: 'split', label: 'Split export: data / map', params: [
    b('fx.cards.split.enabled', 'on (two passes a frame)'), sel('fx.cards.split.mode', 'mode', ['data-vs-map', 'before-after', '2d-vs-3d']), b('fx.cards.split.rawFirst', 'raw data first (left / top); off = the map first'), n('fx.cards.split.beforeYear', 'before year (0 = first epoch)', 0, 2030, 1), sel('fx.cards.split.orientation', 'cut', ['auto', 'vertical', 'horizontal']), n('fx.cards.split.ratio', 'data share', 0.3, 0.7, 0.05),
    n('fx.cards.split.divider', 'divider px', 0, 8, 0.5), b('fx.cards.split.labels', 'labels DATA / MAP'), c('fx.cards.split.rawColor', 'raw data colour'),
  ] };
