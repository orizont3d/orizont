import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'satelliteNight', label: 'Night lights from orbit (NASA Black Marble 2016) at regional zooms', params: [b('fx.satelliteNight.enabled', 'on'), n('fx.satelliteNight.opacity', 'opacity', 0, 1, 0.05), n('fx.satelliteNight.fadeFrom', 'whole up to zoom', 5, 12, 0.1), n('fx.satelliteNight.fadeTo', 'gone by zoom', 6, 14, 0.1)] };
