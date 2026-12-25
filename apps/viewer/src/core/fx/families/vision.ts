import { sel, type FxFamily } from '../params';

export const family: FxFamily = { id: 'vision', label: 'Colour vision (the whole page, for checking)', params: [sel('fx.vision.simulate', 'see as', ['off', 'protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia'])] };
