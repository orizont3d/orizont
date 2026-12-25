import { n, b, txt, type FxFamily } from '../params';

export const family: FxFamily = { id: 'spikes', label: 'Population spikes', params: [
    b('fx.spikes.enabled', 'on'), n('fx.spikes.scale', 'm per person (linear) / x100 km per decade (log)', 0.01, 2, 0.01), b('fx.spikes.log', 'log heights'),
    n('fx.spikes.radius', 'square side (share of 5 km)', 0.1, 1, 0.05), txt('fx.spikes.ramp', 'ramp (comma colours; empty = theme)'), b('fx.spikes.tipFade', 'fade to the tip'), n('fx.spikes.opacity', 'opacity', 0.1, 1, 0.05),
  ] };
