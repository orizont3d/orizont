import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'skyLabels', label: 'Names on the sky from the ground', params: [
    b('fx.skyLabels.enabled', 'names of stars and constellations'), n('fx.skyLabels.stars', 'star names at most', 0, 20, 1), n('fx.skyLabels.constellations', 'constellation names at most', 0, 20, 1),
    n('fx.skyLabels.maxMagnitude', 'name stars down to magnitude', 0, 3, 0.1), n('fx.skyLabels.minAltitude', 'nothing named under (degrees)', 5, 40, 1), n('fx.skyLabels.separation', 'names apart at least (degrees)', 0, 20, 1),
    n('fx.skyLabels.starCap', 'magnitude filter of the stars (0 = the place\'s own limit)', 0, 6.5, 0.1),
  ] };
