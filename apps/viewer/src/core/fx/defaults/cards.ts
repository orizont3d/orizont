import { STACK } from '../../stack916';
import { SPLIT } from '../../split';
export const cards = () => ({ titleStyle: 'box' as 'box' | 'bar' | 'print', titleBar: 0.6, hookSeconds: 2, hookSize: 6, hookOutline: true, clockSize: 8, clockDate: true, cartouchePosition: 'bottom-right' as 'bottom-right' | 'bottom-left' | 'top-right', cartoucheWidth: 28, cartoucheScale: true, cartoucheNorth: true, cartoucheSources: true, cartoucheOpacity: 0.92, drawnBy: '', cartoucheInApp: true, countUp: 0, accentBar: false, sparkHeight: 0, letterbox: false, split: { ...SPLIT }, stack: { ...STACK } });
