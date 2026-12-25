import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'hazardMarks', label: 'Hazards: which of the module\'s marks a story step shows (squares, cities, epicenters with the agencies\' names, the 1986 ring)', params: [
    b('fx.hazardMarks.enabled', 'on (a story step; off = the module as it is)'), b('fx.hazardMarks.cells', 'the 10 km squares'), b('fx.hazardMarks.cities', 'the cities and their felt values'),
    b('fx.hazardMarks.epicenters', 'the agencies\' epicenters'), b('fx.hazardMarks.agencies', 'each epicenter named by its agency, with a leader'), n('fx.hazardMarks.agencyKm', 'the names stand this far from their points (km)', 20, 120, 2),
    b('fx.hazardMarks.today', 'last night\'s event as the red flame with its ring'), n('fx.hazardMarks.waveAlpha', 'waves round the flame: strongest alpha', 0, 1, 0.05), n('fx.hazardMarks.waveWidth', 'waves: line (px on the 1080 frame)', 0.5, 6, 0.1), n('fx.hazardMarks.wavePeriod', 'waves: seconds one takes (1 or more)', 1, 8, 0.1), n('fx.hazardMarks.waveFrom', 'waves: start this far from the flame (px, nothing inside)', 0, 120, 2), n('fx.hazardMarks.waveTo', 'waves: reach (px)', 20, 240, 2),
    b('fx.hazardMarks.preferred', 'only the preferred epicenter (one mark for the event)'), b('fx.hazardMarks.ref1986', 'the 1986 marker ring'),
  ] };
