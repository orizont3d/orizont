import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'leaves', label: 'Autumn leaves and bare branches', params: [b('fx.leaves.enabled', 'on (from zoom 15, by the clock\'s season)'), n('fx.leaves.perTree', 'leaves per tree', 1, 20, 1), n('fx.leaves.max', 'at most', 200, 8000, 100), n('fx.leaves.size', 'size', 0.5, 3, 0.1)] };
