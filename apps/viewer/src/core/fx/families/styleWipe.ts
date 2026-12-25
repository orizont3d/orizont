import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'styleWipe', label: 'Style transition, a wipe', params: [b('fx.styleWipe.enabled', 'on'), n('fx.styleWipe.seconds', 'seconds', 0.2, 3, 0.1), n('fx.styleWipe.angle', 'angle (deg)', 0, 180, 5), n('fx.styleWipe.softness', 'edge softness', 0.02, 0.4, 0.02)] };
