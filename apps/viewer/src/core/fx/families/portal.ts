import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'portal', label: 'The portal, a circle of today\'s buildings over the old sheet', params: [b('fx.portal.enabled', 'on'), n('fx.portal.radius', 'radius (m)', 50, 2000, 10), n('fx.portal.seconds', 'seconds along the path', 0, 20, 0.5), n('fx.portal.delay', 'delay (s)', 0, 5, 0.1), n('fx.portal.ring', 'ring width (px)', 0, 6, 0.5), n('fx.portal.ringOpacity', 'ring opacity', 0, 1, 0.05), n('fx.portal.dwell', 'rest at each stop (s)', 0, 6, 0.1)] };
