import { b, n, type FxFamily } from '../params';

/** A 1.7 m human figure for scale at one point of a close-up (three/scale-figure-layer.ts). */
export const family: FxFamily = { id: 'scaleFigure', label: 'Human figure for scale (1.7 m)', params: [b('fx.scaleFigure.enabled', 'on'), n('fx.scaleFigure.height', 'height (m)', 1, 2.2, 0.05)] };
