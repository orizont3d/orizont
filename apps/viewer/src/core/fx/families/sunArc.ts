import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'sunArc', label: 'The Sun\'s path over the map', params: [
    b('fx.sunArc.enabled', 'arc, hours and the Sun now'), n('fx.sunArc.radius', 'dome radius m', 200, 3000, 50), b('fx.sunArc.solstices', 'June and December arcs'),
    n('fx.sunArc.phaseStep', 'eclipse phase every min', 5, 30, 1),
  ] };
