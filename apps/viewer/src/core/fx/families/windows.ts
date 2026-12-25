import { b, n, type FxFamily } from '../params';

export const family: FxFamily = { id: 'windows', label: 'Lit windows', params: [
    n('fx.windows.storey', 'storey m', 2.4, 5, 0.1), n('fx.windows.spacing', 'spacing m', 1.5, 8, 0.1), n('fx.windows.width', 'width m', 0.5, 4, 0.1),
    n('fx.windows.height', 'height m', 0.5, 3, 0.1), n('fx.windows.sill', 'sill m', 0, 2, 0.05), n('fx.windows.coolShare', 'cool share', 0, 1, 0.01),
    n('fx.windows.glow', 'glow', 0, 2, 0.05), n('fx.windows.glowFalloff', 'glow falloff', 1, 30, 0.5), n('fx.windows.flicker', 'flicker', 0, 0.6, 0.01),
    n('fx.windows.farGain', 'far gain', 0, 3, 0.05),
    n('fx.windows.kelvinWarm', 'warm windows K (0 = theme)', 0, 6500, 100), n('fx.windows.kelvinCool', 'cool windows K (0 = theme)', 0, 9000, 100), n('fx.windows.shareScale', 'share lit x', 0, 2, 0.05), b('fx.windows.knownOnly', 'lit only on a known height'), b('fx.windows.candle', 'with it: the unknown heights candle-faint'),
  ] };
