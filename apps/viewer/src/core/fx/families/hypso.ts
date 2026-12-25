import { n, b, txt, type FxFamily } from '../params';

export const family: FxFamily = { id: 'hypso', label: 'Hypsometric tint', params: [
    b('fx.hypso.enabled', 'on'), b('fx.hypso.stretch', 'stretch to the heights in view (3D terrain)'), n('fx.hypso.min', 'fixed min m', -100, 4000, 10), n('fx.hypso.max', 'fixed max m', 0, 5000, 10),
    n('fx.hypso.clip', 'stretch clip %', 0, 20, 1), n('fx.hypso.opacity', 'opacity', 0, 1, 0.05), n('fx.hypso.gamma', 'gamma', 0.3, 3, 0.05), n('fx.hypso.steps', 'colour stops', 2, 32, 1),
    txt('fx.hypso.ramp', 'ramp (comma colours; empty = theme)'), b('fx.hypso.multidirectional', 'multidirectional hillshade'), b('fx.hypso.colouredLight', 'coloured lights and shadows (F1)'),
  ] };
