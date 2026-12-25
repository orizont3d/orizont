import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'groundImagery', label: 'the MApN orthophoto on the ground (CC BY 4.0, tier A; the place\'s ortho source)', params: [
    b('fx.groundImagery.enabled', 'on'), n('fx.groundImagery.minZoom', 'from zoom (nothing asked under it)', 10, 16, 0.5), n('fx.groundImagery.fullZoom', 'whole from zoom', 10, 17, 0.5),
    n('fx.groundImagery.opacity', 'opacity', 0, 1, 0.05), n('fx.groundImagery.saturation', 'saturation close in', -1, 0.5, 0.05), n('fx.groundImagery.farSaturation', 'saturation far out', -1, 0.5, 0.05),
    n('fx.groundImagery.contrast', 'contrast', -0.5, 0.5, 0.01), n('fx.groundImagery.brightnessMax', 'brightness max', 0, 1, 0.01),
    b('fx.groundImagery.thematic', 'a step with data: the ground drained and faint'), b('fx.groundImagery.night', 'after dark: the photo dimmed'),
  ] };
