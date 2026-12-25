import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'waterlines', label: 'Waterlining (lines along the shore)', params: [
    b('fx.water.lines.enabled', 'engraved lines in the water'), c('fx.water.lines.color', 'colour (empty = from the theme)'),
    n('fx.water.lines.opacity', 'first line opacity', 0.1, 1, 0.05), n('fx.water.lines.width', 'width px', 0.3, 2, 0.1), n('fx.water.lines.fade', 'fade per line', 0, 0.2, 0.01),
  ] };
