import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'paint', label: 'Painterly look (Kuwahara)', params: [
    b('fx.paint.enabled', 'oil sketch under the labels'), n('fx.paint.radius', 'brush px', 1, 8, 0.5), n('fx.paint.mix', 'paint share', 0, 1, 0.05),
  ] };
