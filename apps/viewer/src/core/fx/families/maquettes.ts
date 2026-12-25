import { b, n, type FxFamily } from '../params';

export const family: FxFamily = { id: 'maquettes', label: 'Landmark maquettes', params: [b('fx.maquettes.enabled', 'on'), b('fx.maquettes.facade', 'facade: the development map\'s curtain wall'), b('fx.maquettes.plaster', 'white plaster over stone, no window drawn'), b('fx.maquettes.fit', 'fit the volumes to the real outline'), n('fx.maquettes.fitMargin', 'at most this many times the outline', 1, 1.3, 0.01)] };
