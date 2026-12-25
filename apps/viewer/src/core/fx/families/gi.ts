import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'gi', label: 'Baked light (diorama)', params: [
    b('fx.gi.enabled', 'on'), n('fx.gi.probes', 'probes across', 4, 32, 1), n('fx.gi.layers', 'probe layers up', 2, 8, 1),
    n('fx.gi.bounces', 'bounces', 0, 2, 1), n('fx.gi.cubemap', 'probe cubemap px', 8, 64, 8),
  ] };
