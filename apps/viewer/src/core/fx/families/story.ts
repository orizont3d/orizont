import { n, type FxFamily } from '../params';

export const family: FxFamily = { id: 'story', label: 'Story highlights', params: [n('fx.story.focusOpacity', 'focus glow', 0, 1, 0.01), n('fx.story.focusBlur', 'focus blur', 0, 1, 0.05), n('fx.story.lineOpacity', 'line opacity', 0, 1, 0.01)] };
