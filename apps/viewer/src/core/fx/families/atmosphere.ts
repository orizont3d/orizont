import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'atmosphere', label: 'Globe atmosphere rim', params: [
    c('fx.atmosphere.rimA', 'rim at the planet (empty = accent-secondary)'), c('fx.atmosphere.rimB', 'rim at the outer edge (empty = the same)'),
    n('fx.atmosphere.power', 'falloff power', 0.5, 8, 0.1), n('fx.atmosphere.intensity', 'intensity', 0, 2, 0.05), n('fx.atmosphere.width', 'outer radius (planet radii)', 1.01, 1.6, 0.005),
    n('fx.atmosphere.clouds', 'clouds opacity (0 = none)', 0, 1, 0.05), n('fx.atmosphere.cloudTurn', 'clouds: minutes for a turn', 2, 240, 1),
    n('fx.atmosphere.nightRim', 'halo on the night side (share)', 0, 1, 0.01), n('fx.atmosphere.mie', 'terminator warm band', 0, 2, 0.05), n('fx.atmosphere.lightsGlow', 'night lights aura', 0, 2, 0.05), b('fx.atmosphere.skyMap', 'the sky picture (NASA Deep Star Maps) behind the planet'),
  ] };
