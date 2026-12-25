import { b, sel, txt, type FxFamily } from '../params';

export const family: FxFamily = { id: 'techOverlay', label: 'Technical clip overlay', params: [b('fx.techOverlay.enabled', 'on'), txt('fx.techOverlay.title', 'title'), txt('fx.techOverlay.sentence', 'one sentence'), sel('fx.techOverlay.style', 'style', ['glass', 'terminal']), b('fx.paramCard', 'the tune card in frame')] };
