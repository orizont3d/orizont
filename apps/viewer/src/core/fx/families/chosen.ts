import { n, c, sel, type FxFamily } from '../params';

export const family: FxFamily = { id: 'chosen', label: 'The chosen building', params: [sel('fx.chosen.style', 'style', ['accent', 'cold-white']), c('fx.chosen.cold', 'cold white'), n('fx.chosen.fill', 'fill opacity', 0, 1, 0.02), n('fx.chosen.edge', 'edge px (0 = none)', 0, 6, 0.5)] };
