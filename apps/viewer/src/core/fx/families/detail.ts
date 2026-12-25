import { sel, type FxFamily } from '../params';

export const family: FxFamily = { id: 'detail', label: 'Detail of the map (schematic / city / street)', params: [sel('fx.detail', 'level', ['schematic', 'city', 'street', 'max'])] };
