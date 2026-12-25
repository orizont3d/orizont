import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'street', label: 'Street', params: [
    c('street.asphalt', 'asphalt'), c('street.footway', 'footway'), c('street.kerb', 'kerb'), c('street.marking', 'marking'),
    n('street.markingOpacity', 'marking opacity', 0, 1, 0.05), n('street.grain', 'grain', 0, 1, 0.01),
    b('street.lanes', 'lane lines'), b('street.crossings', 'crossings'),
  ] };
