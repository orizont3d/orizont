import { n, b, sel, type FxFamily } from '../params';

export const family: FxFamily = { id: 'lensDrops', label: 'Drops on the lens', params: [b('fx.lensDrops.enabled', 'on'), sel('fx.lensDrops.source', 'when', ['real', 'manual']), n('fx.lensDrops.amount', 'wetness', 0, 1, 0.05), n('fx.lensDrops.size', 'drop size', 0.5, 2.5, 0.1)] };
