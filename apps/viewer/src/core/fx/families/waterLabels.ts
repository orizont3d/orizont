import { n, c, b, sel, type FxFamily } from '../params';

export const family: FxFamily = { id: 'waterLabels', label: 'Water names (on the curve)', params: [
    b('fx.waterLabels.enabled', 'style the basemap water names'), sel('fx.waterLabels.font', 'font', ['EB Garamond Italic', 'Noto Sans Italic', 'Noto Sans Regular', 'Noto Sans Bold']),
    n('fx.waterLabels.size', 'size at z14 px', 8, 18, 0.5), n('fx.waterLabels.letterSpacing', 'letter spacing', 0, 0.5, 0.01), n('fx.waterLabels.spacing', 'repeat every px', 150, 1200, 25),
    c('fx.waterLabels.color', 'colour (empty = from the theme)'), b('fx.waterLabels.caps', 'seas and lakes in spaced capitals (F25)'), n('fx.waterLabels.capsSpacing', 'capitals: letter spacing', 0, 0.8, 0.02), c('fx.waterLabels.lightColor', 'blue on a light theme'), n('fx.waterLabels.opacity', 'opacity', 0, 1, 0.05),
  ] };
