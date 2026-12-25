import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'tiltShift', label: 'Tilt-shift', params: [
    b('fx.tiltShift.enabled', 'on'), n('fx.tiltShift.focusY', 'band centre (0 top, 1 bottom)', 0, 1, 0.01), n('fx.tiltShift.band', 'band height', 0, 1, 0.01),
    n('fx.tiltShift.feather', 'ramp to full blur', 0, 0.6, 0.01), n('fx.tiltShift.blur', 'blur at the edges (% frame h)', 0, 3, 0.05), n('fx.tiltShift.saturation', 'saturation', 0.5, 2, 0.05),
  ] };
