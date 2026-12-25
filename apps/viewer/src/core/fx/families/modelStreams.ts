import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'modelStreams', label: 'Streams the relief asks for', params: [b('fx.modelStreams.enabled', 'on'), n('fx.modelStreams.opacity', 'opacity', 0, 1, 0.05)] };
