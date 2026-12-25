import { n, type FxFamily } from '../params';

export const family: FxFamily = { id: 'lamps', label: 'Street lamps', params: [
    n('fx.lamps.spacing', 'spacing m', 10, 80, 1), n('fx.lamps.pool', 'pool radius m', 2, 40, 0.5), n('fx.lamps.poolOpacity', 'pool opacity', 0, 1, 0.01),
    n('fx.lamps.head', 'head radius m', 0.2, 5, 0.1), n('fx.lamps.headHeight', 'head height m', 3, 15, 0.5),
  ] };
