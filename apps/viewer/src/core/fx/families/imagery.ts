import { n, type FxFamily } from '../params';

export const family: FxFamily = { id: 'imagery', label: 'Aerial imagery', params: [
    n('fx.imagery.brightnessMax', 'brightness max', 0, 1, 0.01), n('fx.imagery.saturation', 'saturation', -1, 1, 0.01), n('fx.imagery.contrast', 'contrast', -1, 1, 0.01), n('fx.imagery.farSaturation', 'saturation far out', -1, 1, 0.01), n('fx.imagery.farZoom', 'far out at zoom', 8, 18, 0.1), n('fx.imagery.nearZoom', 'colour back by zoom', 8, 20, 0.1),
  ] };
