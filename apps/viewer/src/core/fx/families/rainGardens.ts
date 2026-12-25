import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'rainGardens', label: 'Rain gardens along the main streets\' kerbs', params: [
    b('fx.rainGardens.enabled', 'on'), n('fx.rainGardens.fromZoom', 'from zoom', 15, 22, 0.1), n('fx.rainGardens.width', 'bed width (m)', 0.8, 3, 0.1), n('fx.rainGardens.plants', 'plants height (m)', 0, 1.2, 0.05),
    n('fx.rainGardens.period', 'a bed every (m)', 8, 40, 1), n('fx.rainGardens.length', 'bed length (m)', 3, 20, 0.5), n('fx.rainGardens.share', 'share planted', 0, 1, 0.05),
    c('fx.rainGardens.bed', 'plants in the bed'), c('fx.rainGardens.plant', 'tall plants'), c('fx.rainGardens.gravel', 'gravel'),
  ] };
