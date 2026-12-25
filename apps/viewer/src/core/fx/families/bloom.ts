import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'bloom', label: 'Bloom (lights on the map)', params: [
    b('fx.bloom.enabled', 'on'), n('fx.bloom.strength', 'strength', 0, 3, 0.05), n('fx.bloom.radius', 'radius', 0, 1, 0.05),
    n('fx.bloom.threshold', 'threshold', 0, 1, 0.05), n('fx.bloom.resolution', 'resolution', 0.25, 1, 0.25),
  ] };
