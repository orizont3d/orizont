import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'route', label: 'Route ribbon', params: [
    n('fx.route.width', 'width px', 1, 14, 0.5), c('fx.route.color', 'route left (empty = white)'), n('fx.route.remainingOpacity', 'route left opacity', 0, 1, 0.05),
    c('fx.route.doneColor', 'done (empty = theme sun)'), n('fx.route.chevronSpacing', 'chevrons every px (0 = none)', 0, 300, 5), n('fx.route.chevronSize', 'chevron size', 0.2, 1.5, 0.05),
    n('fx.route.glow', 'glow px (0 = none)', 0, 40, 1), n('fx.route.glowOpacity', 'glow opacity', 0, 1, 0.05),
    b('fx.route.dotted', 'dotted'), n('fx.route.dotGap', 'dot gap, line widths', 0.5, 6, 0.1), b('fx.route.march', 'a column on the move (marching dashes)'), n('fx.route.marchSpeed', 'march, line widths a second', 0.5, 20, 0.5),
  ] };
