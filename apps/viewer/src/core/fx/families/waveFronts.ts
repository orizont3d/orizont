import { n, c, b, txt, type FxFamily } from '../params';

export const family: FxFamily = { id: 'waveFronts', label: 'Hazards: the P and S fronts on the surface, from the travel-time curve (a model), with the cities\' marks', params: [
    b('fx.waveFronts.enabled', 'on (places with a hazard event)'), n('fx.waveFronts.speed', 'time x (real s per clip s)', 1, 30, 1), n('fx.waveFronts.start', 'starts at (real s)', 0, 60, 1),
    n('fx.waveFronts.pWidth', 'P ring (px on the 1080 frame)', 0.5, 6, 0.1), n('fx.waveFronts.sWidth', 'S ring (px)', 0.5, 8, 0.1), n('fx.waveFronts.alpha', 'strength at the epicenter', 0.2, 1, 0.05),
    n('fx.waveFronts.tick', 'a city stays lit (s on screen)', 0.1, 1.5, 0.1), n('fx.waveFronts.stillAt', 'still state at (real s)', 18, 107, 1),
    b('fx.waveFronts.focus', 'one city at a time: an expanded label as the front reaches it'), n('fx.waveFronts.focusHold', 'the expanded label stays (s)', 0.5, 3, 0.1), txt('fx.waveFronts.focusOnly', 'only these cities take the focus (ids, commas; empty = all from the distance below)'), n('fx.waveFronts.focusKm', 'cities nearer than this are left out of the sequence (km)', 0, 300, 10),
    n('fx.waveFronts.run', 'the fronts move for (clip s; 0 = the whole step), then a still hold', 0, 20, 0.5), b('fx.waveFronts.bandLegend', 'the bands\' legend in the clip'), b('fx.waveFronts.bands', 'distance bands tinted as the S front crosses them'), n('fx.waveFronts.bandNear', 'bands: opacity nearest the epicenter', 0, 0.5, 0.01), n('fx.waveFronts.bandFar', 'bands: opacity of the farthest', 0, 0.5, 0.01),
    b('fx.waveFronts.rings', 'distance rings every 100 km (still, dashed)'), b('fx.waveFronts.cityKm', 'each city with its distance from the epicenter (clip)'), b('fx.waveFronts.chartCursor', 'the chart\'s time line follows the rings'),
    b('fx.waveFronts.labels', 'S minus P at each city (clip)'), b('fx.waveFronts.clock', 'seconds from the start (clip)'), c('fx.waveFronts.pColor', 'P (empty = the chart\'s)'), c('fx.waveFronts.sColor', 'S (empty = the chart\'s)'),
  ] };
