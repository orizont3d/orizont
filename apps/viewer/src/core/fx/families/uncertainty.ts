import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'uncertainty', label: 'Uncertainty as transparency', params: [b('fx.uncertainty.enabled', 'draw less certain layers less opaque'), b('fx.uncertainty.smoke', 'smoky edges for the less certain'), n('fx.uncertainty.B', 'B non-commercial', 0.2, 1, 0.05), n('fx.uncertainty.C', 'C API terms', 0.2, 1, 0.05), n('fx.uncertainty.D', 'D licence not confirmed', 0.2, 1, 0.05), n('fx.uncertainty.estimated', 'a model (estimated)', 0.2, 1, 0.05)] };
