import { n, sel, type FxFamily } from '../params';

export const family: FxFamily = { id: 'relief', label: 'Relief as in QGIS', params: [sel('fx.relief.mode', 'mode', ['off', 'slope', 'aspect', 'aspect-slope', 'contours', 'tri', 'tpi', 'curvature', 'tanaka', 'svf', 'hachures', 'swiss', 'geomorphons', 'rock', 'cs', 'hexes', 'wireframe', 'light']), n('fx.relief.opacity', 'opacity (raster techniques)', 0.1, 1, 0.05), n('fx.relief.wireSpacing', 'wireframe grid m', 20, 200, 10), n('fx.relief.wireRadius', 'wireframe radius m', 1000, 10000, 500)] };
