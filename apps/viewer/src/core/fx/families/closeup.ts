import { b, c, n, type FxFamily } from '../params';

export const family: FxFamily = { id: 'closeup', label: 'The close-up under the map\'s last zoom, down to 1:1 (the square\'s setts, modelled after photos: illustrative, not mapped)', params: [b('fx.closeup.enabled', 'on'), n('fx.closeup.from', 'starts over the map at zoom', 20, 24, 0.1), n('fx.closeup.to', 'has replaced the map at zoom', 20, 24, 0.1), c('fx.closeup.color', 'stone'), c('fx.closeup.joint', 'joints'), n('fx.closeup.seed', 'layout seed', 1, 99, 1)] };
