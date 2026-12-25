import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'fogHeight', label: 'Height fog (valley)', params: [
    b('fx.fogHeight.enabled', 'on'), n('fx.fogHeight.base', 'floor m above sea (-1 = lowest ground)', -1, 2500, 1), n('fx.fogHeight.thickness', 'thickness m', 20, 1500, 10),
    n('fx.fogHeight.density', 'density /m', 0, 0.03, 0.0005), n('fx.fogHeight.falloff', 'falloff', 0, 6, 0.1), n('fx.fogHeight.slices', 'slices', 2, 24, 1), c('fx.fogHeight.color', 'colour (sky fog if empty)'), b('fx.fogHeight.aerial', 'aerial perspective (by the view path)'), n('fx.fogHeight.sunGlow', 'day: lit from behind by the Sun', 0, 2, 0.05), c('fx.fogHeight.sunGlowColor', 'day: sun glow colour (warm sunlight if empty)'), n('fx.fogHeight.sunGlowPower', 'day: sun glow lobe', 1, 32, 0.5), n('fx.fogHeight.clearNear', 'clear round the camera m', 0, 3000, 25),
    c('fx.fogHeight.glow', 'night: city light in the low fog (empty = none)'), n('fx.fogHeight.glowGain', 'night: glow at the floor', 0, 1, 0.02), n('fx.fogHeight.glowFalloff', 'night: glow thins with height', 0, 8, 0.25),
    c('fx.fogHeight.groundColor', 'low air tone (empty = none)'), n('fx.fogHeight.groundFalloff', 'low air tone thins with height', 0, 8, 0.25),
  ] };
