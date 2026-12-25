import { n, type FxFamily } from '../params';

export const family: FxFamily = { id: 'extrusionRise', label: 'The 3D buildings rising from the ground over the step', params: [n('fx.extrusionRise.seconds', 'seconds (0 = off)', 0, 10, 0.5), n('fx.extrusionRise.delay', 'delay (s)', 0, 5, 0.1)] };
