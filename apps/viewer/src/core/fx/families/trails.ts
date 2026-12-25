import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'trails', label: 'Light trails (M4, flights)', params: [
    n('fx.trails.trail', 'trail seconds', 60, 3600, 30), n('fx.trails.fade', 'tail fade', 0.5, 4, 0.1), n('fx.trails.width', 'width px', 0.5, 12, 0.5),
    n('fx.trails.headGlow', 'head glow', 0, 2, 0.1), n('fx.trails.headSeconds', 'head seconds', 5, 300, 5), n('fx.trails.altMin', 'ramp from (m above airport)', 0, 5000, 100),
    n('fx.trails.altMax', 'ramp to (m)', 1000, 15000, 250), n('fx.trails.exaggeration', 'altitude x', 0.2, 5, 0.1), n('fx.trails.opacity', 'opacity', 0, 1, 0.05), b('fx.trails.generalAviation', 'general aviation too'),
  ] };
