import { n, c, b, txt, type FxFamily } from '../params';

export const family: FxFamily = { id: 'treeBalls', label: 'Low-poly round trees', params: [b('fx.treeBalls.enabled', 'on'), c('fx.treeBalls.color', 'crown colour'), n('fx.treeBalls.size', 'size', 0.5, 2.5, 0.05), n('fx.treeBalls.max', 'at most', 100, 5000, 100), txt('fx.treeBalls.mix', 'crown colour mix, "#rrggbb:share, ..." (a look, not the species; empty = the one colour)')] };
