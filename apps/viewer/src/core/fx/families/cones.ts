import { n, c, b, sel, type FxFamily } from '../params';

export const family: FxFamily = { id: 'cones', label: 'Conifers in miniature', params: [
    b('fx.cones.enabled', 'on (in the basemap\'s woods, from zoom 13)'), n('fx.cones.spacing', 'metres between trees', 10, 60, 1), n('fx.cones.height', 'cone height m', 4, 40, 1), n('fx.cones.radius', 'cone radius m', 1, 10, 0.2),
    c('fx.cones.color', 'colour'), n('fx.cones.shadow', 'shadow darkness', 0, 1, 0.02), n('fx.cones.shadowLength', 'shadow length (radii)', 0.5, 4, 0.1), n('fx.cones.max', 'at most', 1000, 40000, 1000), sel('fx.cones.shape', 'tree form', ['cone', 'round']), n('fx.cones.maxAltitude', 'tree line m (0 = none)', 0, 2600, 50), n('fx.cones.maxSlope', 'no trees steeper than deg (0 = none)', 0, 80, 1),
  ] };
