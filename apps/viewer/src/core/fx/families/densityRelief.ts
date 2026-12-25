import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'densityRelief', label: 'The places\' density as a relief', params: [b('fx.densityRelief.enabled', 'on'), n('fx.densityRelief.delay', 'flat first (s)', 0, 5, 0.1), n('fx.densityRelief.seconds', 'rise over (s)', 0, 15, 0.1), n('fx.densityRelief.height', 'height at the peak (m)', 50, 2000, 25), n('fx.densityRelief.band', 'front width (m)', 200, 4000, 100), n('fx.densityRelief.linesAt', '25/50/75 % lines at (s; 0 = off)', 0, 20, 0.1), n('fx.densityRelief.opacity', 'opacity', 0.2, 1, 0.05)] };
