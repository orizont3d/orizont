import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'navMarks', label: 'Painted marks on the streets', params: [
    b('fx.navMarks.enabled', 'on'), b('fx.navMarks.lanes', 'lane lines (where lanes is tagged)'), b('fx.navMarks.zebras', 'zebras (crossings tagged painted)'),
    b('fx.navMarks.arrows', 'turn arrows (turn:lanes)'), c('fx.navMarks.color', 'colour (empty = the theme ink)'), n('fx.navMarks.opacity', 'opacity', 0, 1, 0.05), n('fx.navMarks.minZoom', 'from zoom', 14, 19, 0.5),
  ] };
