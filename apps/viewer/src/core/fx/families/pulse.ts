import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'pulse', label: 'Pulse rings on the focus', params: [
    b('fx.pulse.enabled', 'on'), n('fx.pulse.period', 'period s', 0.5, 8, 0.1), n('fx.pulse.scale', 'size x', 0.3, 3, 0.05),
    n('fx.pulse.width', 'ring width px', 0.5, 6, 0.25), c('fx.pulse.color', 'colour (empty = accent)'), n('fx.pulse.count', 'rings', 1, 5, 1),
  ] };
