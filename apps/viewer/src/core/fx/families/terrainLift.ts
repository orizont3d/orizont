import { n, type FxFamily } from '../params';

export const family: FxFamily = { id: 'terrainLift', label: 'The relief lifted on a step in perspective', params: [n('fx.terrainLift.factor', 'factor (1 = off)', 1, 3, 0.1), n('fx.terrainLift.seconds', 'seconds', 0, 10, 0.1), n('fx.terrainLift.delay', 'delay (s)', 0, 5, 0.1)] };
