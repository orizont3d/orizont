import { n, b, sel, txt, type FxFamily } from '../params';

export const family: FxFamily = { id: 'joy', label: 'Relief poster, ridgelines', params: [
    n('fx.joy.rows', 'rows', 8, 200, 1), n('fx.joy.scale', 'peak lift (row spacings)', 0.5, 20, 0.5), txt('fx.joy.ramp', 'ramp back to front (empty = ink)'),
    n('fx.joy.stagger', 'seconds between rows (0 = at once)', 0, 0.3, 0.01), n('fx.joy.cols', 'samples along a row', 20, 600, 10), n('fx.joy.lineWidth', 'line px', 0.5, 6, 0.1), sel('fx.joy.colorBy', 'ramp follows', ['row', 'height']), b('fx.joy.dark', 'dark ground'), b('fx.joy.text', 'name and coordinates in the image'),
  ] };
