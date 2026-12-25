import type { Theme } from '../../types';

export const light = (theme?: Pick<Theme, 'ui'>) => ({ dayIntensity: 0.25, dayGain: 0.3, nightIntensity: 0.42, nightColor: theme?.ui?.['accent-secondary'] ?? '#39a9ff', hemiSky: '#9ec5e8', hemiGround: '#6b5a44', hemiIntensity: 0, rakingBoost: 0, exposure: 1, neutral: false, moon: false, minAltitude: 0 });
