import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'pulses', label: 'Pulses on the real departures', params: [
    b('fx.pulses.enabled', 'on (places with a timetable)'), n('fx.pulses.speed', 'x faster than real', 1, 240, 1), n('fx.pulses.life', 'pulse life (timetable s)', 10, 300, 5),
    n('fx.pulses.radius', 'reach m', 20, 400, 10), n('fx.pulses.size', 'size', 0.5, 4, 0.1), c('fx.pulses.color', 'colour (empty = theme accent)'),
  ] };
