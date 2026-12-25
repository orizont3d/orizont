import { n, c, b, sel, type FxFamily } from '../params';

export const family: FxFamily = { id: 'precip', label: 'Rain and snow', params: [
    sel('fx.precip.kind', 'kind', ['none', 'rain', 'snow']), sel('fx.precip.source', 'source (real = the snapshot hour by hour)', ['manual', 'real']), b('fx.precip.wetStreets', 'wet streets after real rain'), n('fx.precip.density', 'drops x 1000', 0.2, 10, 0.1), n('fx.precip.speed', 'falls per second', 0.2, 4, 0.05),
    n('fx.precip.wind', 'wind (share of the fall)', -1, 1, 0.05), n('fx.precip.size', 'streak / flake px', 2, 60, 1), n('fx.precip.opacity', 'opacity', 0, 1, 0.05), c('fx.precip.color', 'colour (empty = cold white / white)'),
  ] };
