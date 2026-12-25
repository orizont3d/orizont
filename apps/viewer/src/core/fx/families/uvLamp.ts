import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'uvLamp', label: 'UV lamp over the hidden waters', params: [b('fx.uvLamp.enabled', 'on'), n('fx.uvLamp.radius', 'radius (px)', 60, 600, 10), n('fx.uvLamp.dark', 'darkness outside', 0, 1, 0.05), c('fx.uvLamp.tint', 'tint inside'), n('fx.uvLamp.breath', 'breathing (share of the radius)', 0, 0.5, 0.02)] };
