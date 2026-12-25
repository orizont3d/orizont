import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'fieldPhotoCards', label: 'Field photo cards on the map', params: [b('fx.fieldPhotoCards.enabled', 'on'), n('fx.fieldPhotoCards.seconds', 'seconds on screen', 0.5, 4, 0.1), n('fx.fieldPhotoCards.size', 'card size (px)', 60, 240, 10)] };
