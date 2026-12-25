import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'facades', label: 'Facade textures (OSM building:material)', params: [
    b('fx.facades.enabled', 'on'), b('fx.facades.generic', 'storey lines where no material'), b('fx.facades.types', 'a look by building type where no material (F20)'), n('fx.facades.scale', 'pattern size x', 1, 6, 0.5),
    n('fx.facades.strength', 'strength', 0, 1, 0.05), n('fx.facades.minZoom', 'from zoom', 13, 18, 0.5),
  ] };
