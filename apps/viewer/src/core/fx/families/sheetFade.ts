import { n, type FxFamily } from '../params';

export const family: FxFamily = { id: 'sheetFade', label: 'The historic sheet fading in or out over the step', params: [n('fx.sheetFade.seconds', 'seconds (0 = off)', 0, 10, 0.5), n('fx.sheetFade.delay', 'delay (s)', 0, 5, 0.1), n('fx.sheetFade.from', 'from', 0, 1, 0.02), n('fx.sheetFade.to', 'to', 0, 1, 0.02)] };
