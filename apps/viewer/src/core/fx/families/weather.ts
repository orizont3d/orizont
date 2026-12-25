import { b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'weather', label: 'Weather', params: [b('fx.weather.temperature', 'real temperature beside the clock (Open-Meteo)')] };
