import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'aerial', label: 'Aerial perspective on the buildings (needs fx.extrusion.shader)', params: [b('fx.aerial.enabled', 'on'), n('fx.aerial.density', 'haze per km at the ground', 0, 1, 0.01), n('fx.aerial.height', 'haze scale height m', 100, 6000, 100), n('fx.aerial.strength', 'strength', 0, 1, 0.05)] };
