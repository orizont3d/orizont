import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'poiLabels', label: 'The place\'s points of interest labelled up close (churches, theatres, museums, parks)', params: [b('fx.poiLabels.enabled', 'on'), n('fx.poiLabels.minZoom', 'from zoom', 12, 17, 0.5), n('fx.poiLabels.size', 'text size (x the labels)', 0.8, 1.6, 0.05)] };
