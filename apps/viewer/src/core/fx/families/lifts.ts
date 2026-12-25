import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'lifts', label: 'Cabins on the real aerialways', params: [
    b('fx.lifts.enabled', 'on (OSM cable cars, gondolas, chair lifts; from zoom 11)'), c('fx.lifts.color', 'cabins (empty = theme accent)'), n('fx.lifts.speed', 'speed x', 0, 5, 0.1), n('fx.lifts.clearance', 'cable over the ground m', 4, 40, 1),
  ] };
