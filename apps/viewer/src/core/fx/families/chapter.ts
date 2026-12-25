import { n, b, txt, type FxFamily } from '../params';

export const family: FxFamily = { id: 'chapter', label: 'Chapter title', params: [b('fx.chapter.enabled', 'on (bottom-left, also in photo mode)'), txt('fx.chapter.text', 'text (empty = the place\'s name)'), n('fx.chapter.size', 'size (% of the window width)', 3, 14, 0.5)] };
