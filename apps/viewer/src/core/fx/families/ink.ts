import { n, c, b, sel, type FxFamily } from '../params';

export const family: FxFamily = { id: 'ink', label: 'Ink (paper, edges, tone)', params: [
    b('fx.ink.enabled', 'on'), n('fx.ink.lineWidth', 'edge width px', 0.5, 3, 0.1), c('fx.ink.lineColor', 'edge colour'), c('fx.ink.paper', 'paper'),
    sel('fx.ink.tone', 'tone', ['dots', 'hatch', 'cross']), n('fx.ink.toneScale', 'tone cell px', 3, 16, 1), n('fx.ink.thresholds.0', 'tone from shade <', 0, 1, 0.05), n('fx.ink.thresholds.1', 'two steps <', 0, 1, 0.05), n('fx.ink.thresholds.2', 'three steps <', 0, 1, 0.05),
  ] };
