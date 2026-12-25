import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'gloss', label: 'Points as glossy spheres', params: [b('fx.gloss.enabled', 'on'), c('fx.gloss.color', 'colour (empty = accent)'), n('fx.gloss.radius', 'radius (m)', 2, 80, 1), n('fx.gloss.max', 'at most', 20, 2000, 20), b('fx.gloss.pill', 'the white pill with the day')] };
