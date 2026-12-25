import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'flags', label: 'Flags in the real wind', params: [
    b('fx.flags.enabled', 'on (OSM flagpoles only)'), n('fx.flags.size', 'cloth size x life', 1, 8, 0.5), n('fx.flags.pole', 'pole height when untagged m', 3, 30, 1), c('fx.flags.color', 'cloth (empty = theme accent)'),
  ] };
