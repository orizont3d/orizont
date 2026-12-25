import { n, c, b, sel, type FxFamily } from '../params';

export const family: FxFamily = { id: 'floodWater', label: 'Flood water with visible depth (?f=apa-z26)', params: [
  b('fx.floodWater.enabled', 'on (inside fx.waterMirror.extent only)'),
  c('fx.floodWater.c0', 'depth under 0.5 m'), c('fx.floodWater.c1', 'depth 0.5 to 1 m'), c('fx.floodWater.c2', 'depth 1 to 2 m'), c('fx.floodWater.c3', 'depth over 2 m'), c('fx.floodWater.unknown', 'depth not given'),
  n('fx.floodWater.absorb', 'absorption per meter', 0, 4, 0.1), n('fx.floodWater.opacityMin', 'opacity, no depth', 0.5, 0.8, 0.01), n('fx.floodWater.opacityMax', 'opacity, deep (max 0.8)', 0.5, 0.8, 0.01),
  n('fx.floodWater.reflectBase', 'reflection from above', 0, 0.35, 0.01), n('fx.floodWater.reflect', 'reflection at a grazing view', 0, 0.35, 0.01), n('fx.floodWater.reflectMax', 'reflection cap', 0, 0.35, 0.01),
  n('fx.floodWater.waves', 'waves (0 = flat)', 0, 1, 0.05), n('fx.floodWater.ripple', 'ripples', 0, 1, 0.05), n('fx.floodWater.glint', 'sun glint cap', 0, 0.3, 0.05),
  b('fx.floodWater.city', 'mirror the city (reads as an event, off by rule)'),
  n('fx.floodWater.bank', 'wet bank width, m (0 = none)', 0, 12, 0.5), c('fx.floodWater.bankColor', 'wet bank color'), n('fx.floodWater.bankOpacity', 'wet bank opacity', 0, 0.6, 0.02),
  sel('fx.floodWater.quality', 'quality', ['auto', 'full', 'lite']),
] };
