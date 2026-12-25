import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'sheetWindow', label: 'The circle as a window on the old sheet', params: [b('fx.sheetWindow.enabled', 'on'), n('fx.sheetWindow.radius', 'radius (m)', 200, 6000, 50), n('fx.sheetWindow.opacity', 'mask opacity', 0, 1, 0.05), n('fx.sheetWindow.ring', 'ring width (px)', 0, 6, 0.5), n('fx.sheetWindow.ringOpacity', 'ring opacity', 0, 1, 0.05), b('fx.sheetWindow.labels', 'today\'s labels')] };
