import { n, c, b, sel, type FxFamily } from '../params';

export const family: FxFamily = { id: 'clouds', label: 'Clouds', params: [
    sel('fx.clouds.mode', 'mode', ['off', 'sprite']), sel('fx.clouds.style', 'shape (F22)', ['puffs', 'slabs']), b('fx.clouds.underlit', 'lit from below at sunset'), sel('fx.clouds.source', 'sky from', ['manual', 'real']), n('fx.clouds.coverage', 'coverage', 0, 1, 0.05), n('fx.clouds.altitude', 'altitude m', 300, 6000, 50), n('fx.clouds.thickness', 'deck depth m', 0, 2000, 50),
    n('fx.clouds.size', 'cloud size m', 200, 4000, 50), n('fx.clouds.opacity', 'opacity', 0, 1, 0.05), n('fx.clouds.drift', 'drift m/s', 0, 30, 0.5), n('fx.clouds.wind', 'wind to (deg)', 0, 360, 5),
    n('fx.clouds.segments', 'puffs per cloud', 3, 24, 1), n('fx.clouds.puff', 'puff volume', 0.1, 0.6, 0.02), n('fx.clouds.shadows', 'shadows on the ground', 0, 1, 0.05), c('fx.clouds.color', 'colour (sky tint if empty)'),
  ] };
