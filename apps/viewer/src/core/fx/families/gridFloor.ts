import { n, c, b, sel, type FxFamily } from '../params';

export const family: FxFamily = { id: 'gridFloor', label: 'Floor grid (previs)', params: [b('fx.gridFloor.enabled', 'on'), sel('fx.gridFloor.mode', 'lines or dots (F13)', ['lines', 'dots']), n('fx.gridFloor.spacing', 'spacing (m)', 5, 200, 5), c('fx.gridFloor.color', 'colour'), n('fx.gridFloor.opacity', 'opacity', 0, 1, 0.05), n('fx.gridFloor.width', 'width (px)', 0.5, 3, 0.25)] };
