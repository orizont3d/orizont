import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'pitches', label: 'Sports pitches as matte asphalt', params: [b('fx.pitches.enabled', 'on'), c('fx.pitches.color', 'colour'), n('fx.pitches.opacity', 'opacity', 0, 1, 0.05)] };
