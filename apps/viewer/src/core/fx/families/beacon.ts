import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'beacon', label: 'One real light (on water: its reflection)', params: [b('fx.beacon.enabled', 'on'), n('fx.beacon.size', 'size', 2, 30, 1), b('fx.beacon.reflect', 'reflection on water'), n('fx.beacon.length', 'reflection length (m)', 50, 1000, 10), n('fx.beacon.opacity', 'opacity', 0, 1, 0.05)] };
