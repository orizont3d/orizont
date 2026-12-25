import { n, type FxFamily } from '../params';

export const family: FxFamily = { id: 'drawnLeave', label: 'The drawn paper fading away over the real map', params: [n('fx.drawn.leave', 'seconds (0 = stays)', 0, 10, 0.1), n('fx.drawn.leaveAt', 'after (s)', 0, 20, 0.1)] };
