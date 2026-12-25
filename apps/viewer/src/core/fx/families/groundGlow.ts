import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'groundGlow', label: 'Lines that light the ground (F9)', params: [b('fx.groundGlow.enabled', 'on'), n('fx.groundGlow.width', 'glow width (px at z16)', 6, 80, 1), n('fx.groundGlow.opacity', 'opacity', 0, 0.8, 0.01)] };
