import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'sceneTitle', label: 'Title in the scene', params: [b('fx.sceneTitle.enabled', 'on (placed when applied)'), n('fx.sceneTitle.distance', 'beyond the centre (m)', 0, 3000, 50), n('fx.sceneTitle.height', 'letter height (m)', 40, 800, 10), c('fx.sceneTitle.color', 'colour (empty = ink)'), n('fx.sceneTitle.opacity', 'opacity', 0.2, 1, 0.05), n('fx.sceneTitle.condense', 'condensed', 0.35, 1, 0.01)] };
