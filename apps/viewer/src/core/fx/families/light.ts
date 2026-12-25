import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'light', label: 'Light on buildings', params: [
    n('fx.light.dayIntensity', 'day base', 0, 1, 0.01), n('fx.light.dayGain', 'day gain', 0, 1, 0.01),
    n('fx.light.nightIntensity', 'night', 0, 1, 0.01), c('fx.light.nightColor', 'night colour'),
    c('fx.light.hemiSky', 'sky tint'), c('fx.light.hemiGround', 'ground tint'), n('fx.light.hemiIntensity', 'sky / ground tint amount', 0, 1, 0.02),
    b('fx.light.neutral', 'white light at every hour (the buildings keep one colour)'), b('fx.light.moon', 'from the real Moon while it is up'), n('fx.light.rakingBoost', 'low sun boost (5-30 deg)', 0, 0.6, 0.01), n('fx.light.exposure', 'exposure', 0.3, 2, 0.05),
  ] };
