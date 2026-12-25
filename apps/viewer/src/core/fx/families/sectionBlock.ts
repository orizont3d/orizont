import { n, b, c, type FxFamily } from '../params';

export const family: FxFamily = { id: 'sectionBlock', label: 'Terrain block cut along a line, canal tube with pulses', params: [b('fx.sectionBlock.enabled', 'on'), n('fx.sectionBlock.width', 'block width (m)', 100, 1500, 50), n('fx.sectionBlock.exag', 'vertical exaggeration', 1, 10, 0.5), n('fx.sectionBlock.floor', 'floor below the lowest ground (m)', 10, 200, 10), n('fx.sectionBlock.tubeRadius', 'tube radius (m)', 1, 20, 1), c('fx.sectionBlock.face', 'cut face'), c('fx.sectionBlock.pulses.color', 'pulses'),
  b('fx.sectionBlock.whole', 'the tube along the whole mapped route'), b('fx.sectionBlock.block', 'the ground block and its cut face'), b('fx.sectionBlock.labels', 'boxed labels and notes in the clip (figures from the manifest)'),
  n('fx.sectionBlock.open.radius', 'open stretches: radius (share of the tube)', 0.2, 1, 0.05), n('fx.sectionBlock.open.lighten', 'open stretches: lighter by', 0, 1, 0.05),
  n('fx.sectionBlock.pulses.spacing', 'pulses: metres apart (0 = count over the tube)', 0, 1000, 20), n('fx.sectionBlock.pulses.speed', 'pulses: speed (m/s, with the spacing)', 0, 600, 10),
  n('fx.sectionBlock.schematic.at', 'schematic in place: from (s)', 0, 20, 0.5), n('fx.sectionBlock.schematic.seconds', 'schematic in place: over (s, 0 = never)', 0, 10, 0.5),
  n('fx.sectionBlock.dissolve.at', 'dissolve into the profile: from (s)', 0, 20, 0.5), n('fx.sectionBlock.dissolve.seconds', 'dissolve into the profile: over (s, 0 = never)', 0, 10, 0.5)] };
