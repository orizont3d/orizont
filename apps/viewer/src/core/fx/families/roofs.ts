import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'roofs', label: 'Roofs, parts, colours (OSM Simple 3D Buildings)', params: [
    b('fx.roofs.enabled', 'roof shapes'), b('fx.roofs.parts', 'building parts'), b('fx.roofs.tagColours', 'tagged colours'),
    c('fx.roofs.color', 'roof colour (empty = from the walls)'), n('fx.roofs.vary', 'tones varied round it by building', 0, 1.5, 0.05), n('fx.roofs.minZoom', 'from zoom', 12, 18, 0.5),
    b('fx.roofs.textures', 'roof:material textures'), n('fx.roofs.textureScale', 'pattern size x', 1, 6, 0.5), n('fx.roofs.textureStrength', 'texture strength', 0, 1, 0.05),
  ] };
