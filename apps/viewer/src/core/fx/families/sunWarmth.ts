import { n, b, txt, type FxFamily } from '../params';

export const family: FxFamily = { id: 'sunWarmth', label: 'A warm veil over the clip frame, following the Sun at the clip\'s clock', params: [
    b('fx.sunWarmth.enabled', 'on'), n('fx.sunWarmth.max', 'opacity at the sunrise', 0, 0.3, 0.01), txt('fx.sunWarmth.color', 'colour'), n('fx.sunWarmth.from', 'starts at (deg)', -12, 5, 0.5), n('fx.sunWarmth.full', 'full at (deg)', -6, 10, 0.5),
    n('fx.sunWarmth.easeAbove', 'eases above (deg)', 0, 40, 1), n('fx.sunWarmth.keep', 'share kept by day', 0, 1, 0.05),
  ] };
