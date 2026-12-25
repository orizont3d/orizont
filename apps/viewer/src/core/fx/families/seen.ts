import { b, txt, type FxFamily } from '../params';

export const family: FxFamily = { id: 'seen', label: 'The buildings a viewpoint sees, in the accent (a flag per building)', params: [b('fx.seen.enabled', 'on'), txt('fx.seen.key', 'the flag (e.g. seen_esb)')] };
