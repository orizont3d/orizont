import { b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'realWeather', label: 'Only with the real weather (points 198, 205)', params: [b('fx.fogHeight.whenReal', 'height fog only when the weather reports fog'), b('fx.overcast', 'overcast light only when the sky is 85 % covered')] };
