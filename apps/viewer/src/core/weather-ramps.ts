// Colour ramps that survive colour blindness. Pure.
//  - ANOMALY (a value against its normal): diverging, blue to a pale neutral to orange. Never red-green: blue and
//    orange stay apart for protanopia, deuteranopia and tritanopia alike (checked in the tests), and the lightness
//    runs dark - light - dark so the sign is in the lightness as well as in the hue.
//  - TEMPERATURE (absolute): sequential, one lightness direction, cold to hot.
//  - RAIN: sequential blues, the light end is "little".
// Stops are interpolated in OKLab so equal steps look equal. The colours are a code, so the legend repeats them.
import { oklab, parseHex } from '@orizont3d/viewer/core/color';
import { fromOklab } from '@orizont3d/viewer/core/ok-ramp';

export interface Stop { value: number; color: string }
export interface Ramp { id: string; unit: string; stops: Stop[]; /** 'diverging' has a neutral middle at `mid`. */ kind: 'sequential' | 'diverging'; mid?: number }

export const ANOMALY_RAMP: Ramp = {
  id: 'anomaly', unit: '°C', kind: 'diverging', mid: 0,
  stops: [
    { value: -6, color: '#14307a' }, { value: -3, color: '#4a86c8' }, { value: -1, color: '#b9d6ec' }, { value: 0, color: '#f1eee6' },
    { value: 1, color: '#f3cf9a' }, { value: 3, color: '#e0883b' }, { value: 6, color: '#c2561a' },
  ],
};

export const TEMP_RAMP: Ramp = {
  id: 'temperature', unit: '°C', kind: 'sequential',
  stops: [
    { value: -15, color: '#f3f0e8' }, { value: -5, color: '#bcd7ea' }, { value: 5, color: '#79b0cf' }, { value: 15, color: '#f1c57a' },
    { value: 25, color: '#d9833a' }, { value: 35, color: '#7a2d0c' },
  ],
};

export const RAIN_RAMP: Ramp = {
  id: 'rain', unit: 'mm', kind: 'sequential',
  stops: [{ value: 0, color: '#eef3f8' }, { value: 2, color: '#b5d0e8' }, { value: 10, color: '#5b93c6' }, { value: 30, color: '#27569c' }, { value: 80, color: '#142a5e' }],
};

const hex = (c: [number, number, number]) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
const lab = (c: string) => { const rgb = parseHex(c); if (!rgb) throw new Error(`not a hex colour: ${c}`); return oklab(rgb); };

/** The colour of a value on a ramp: OKLab interpolation, clamped to the ends; null for a missing value (drawn as "no data", not as a colour). */
export function rampColor(ramp: Ramp, value: number | null | undefined): string | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const s = ramp.stops;
  if (value <= s[0].value) return s[0].color;
  if (value >= s[s.length - 1].value) return s[s.length - 1].color;
  let i = 0;
  while (value > s[i + 1].value) i++;
  const f = (value - s[i].value) / (s[i + 1].value - s[i].value);
  const a = lab(s[i].color), b = lab(s[i + 1].color);
  return hex(fromOklab([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]));
}

/** MapLibre `interpolate` expression of a ramp for a feature property (a null property falls back to the neutral grey). */
export function rampExpression(ramp: Ramp, prop: string, noData = '#8d8d8d'): unknown[] {
  return ['case', ['==', ['typeof', ['get', prop]], 'number'], ['interpolate', ['linear'], ['get', prop], ...ramp.stops.flatMap((s) => [s.value, s.color])], noData];
}
