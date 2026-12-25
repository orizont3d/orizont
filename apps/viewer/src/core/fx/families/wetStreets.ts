import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'wetStreets', label: 'Wet asphalt, light streaks on the traffic ribbons', params: [
    b('fx.wetStreets.enabled', 'on'), n('fx.wetStreets.gain', 'streaks at a low camera', 0, 1.5, 0.05), n('fx.wetStreets.length', 'streak length (m)', 2, 80, 1),
    b('fx.wetStreets.lamps', 'the street lamps\' reflections too'), c('fx.wetStreets.sheen', 'sheen of the sky glow (empty = none)'), n('fx.wetStreets.sheenGain', 'sheen strength', 0, 0.3, 0.01),
  ] };
