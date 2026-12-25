import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'chimneys', label: 'Smoke in the real wind', params: [
    b('fx.chimneys.enabled', 'on (OSM chimneys only)'), n('fx.chimneys.puffs', 'puffs per chimney', 3, 30, 1), n('fx.chimneys.life', 'puff life s', 3, 20, 1), n('fx.chimneys.height', 'chimney height when untagged m', 5, 120, 1), c('fx.chimneys.color', 'smoke (empty = light grey)'),
  ] };
