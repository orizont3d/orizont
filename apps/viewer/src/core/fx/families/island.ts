import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'island', label: 'Floating island', params: [
    b('fx.island.enabled', 'on'), n('fx.island.depth', 'underside depth (share of width)', 0.2, 1.2, 0.05), n('fx.island.rough', 'rock jaggedness', 0, 0.3, 0.01),
    b('fx.island.cloudSea', 'sea of clouds'), n('fx.island.seaBelow', 'sea under the base (share of width)', 0, 1, 0.05), n('fx.island.puffs', 'puffy clouds by the buildings', 0, 12, 1), b('fx.island.golden', 'golden light'), n('fx.island.aerial', 'aerial perspective in layers', 0, 1, 0.05), c('fx.island.aerialColor', 'aerial perspective colour'),
    b('fx.island.rays', 'light shafts'), n('fx.island.haze', 'warm haze', 0, 1, 0.05),
  ] };
