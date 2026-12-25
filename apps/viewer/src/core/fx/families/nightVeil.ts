import { n, b, txt, type FxFamily } from '../params';

export const family: FxFamily = { id: 'nightVeil', label: 'A night veil over the clip frame, following the Sun at the clip\'s clock', params: [b('fx.nightVeil.enabled', 'on'), n('fx.nightVeil.max', 'opacity at night', 0, 0.8, 0.02), n('fx.nightVeil.dayAbove', 'none above (deg)', -5, 15, 0.5), n('fx.nightVeil.nightBelow', 'full below (deg)', -18, 5, 0.5), txt('fx.nightVeil.color', 'colour')] };
