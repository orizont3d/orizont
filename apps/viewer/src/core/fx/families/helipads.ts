import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'helipads', label: 'Helipads on the roofs', params: [b('fx.helipads.enabled', 'on'), c('fx.helipads.color', 'ring colour'), n('fx.helipads.radius', 'ring radius (m)', 4, 20, 0.5)] };
