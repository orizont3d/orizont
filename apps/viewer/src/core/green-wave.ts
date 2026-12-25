// The car parks are the real ones (OpenStreetMap surface parking, the utopia candidates, ODbL, level A); the order by
// distance from the hero is a staging of the scenario, not a schedule. Pure: a ring at a stage, no clock of its own.
import { clamp01, metresBetween, smooth, type CarPark } from './park-fx-common';

export interface GreenWaveLook {
  enabled: boolean;
  /** A pulse's largest radius (m) for a car park of 2 ha or more; smaller ones by the square root of their area. */
  ring: number;
  /** A pulse's line width (m). */
  width: number;
  /** The share of the wave a pulse lasts (0..1). */
  span: number;
  color: string;
  /** The front itself: a wide faint ring at the wave's reach. */
  front: boolean; frontWidth: number; frontColor: string;
}
export const GREEN_WAVE: GreenWaveLook = { enabled: false, ring: 170, width: 12, span: 0.16, color: '#c8f59a', front: true, frontWidth: 110, frontColor: '#8fdc6e' };

/** Each car park's distance from the hero (m) and the farthest. */
export function waveOf(hero: [number, number], parks: CarPark[]): { d: number[]; max: number } {
  const d = parks.map((p) => metresBetween(hero, [p.lng, p.lat]));
  return { d, max: Math.max(1, ...d) };
}

/** A car park's pulse at stage `city`: radius (m) and opacity, or null before the front reaches it / after it fades. */
export function pulseAt(d: number, max: number, ha: number, city: number, look: Pick<GreenWaveLook, 'ring' | 'span'>): { r: number; a: number } | null {
  const reach = clamp01(city) * max * (1 + look.span);
  const u = (reach - d) / Math.max(1, look.span * max);
  if (u <= 0 || u >= 0.999) return null;
  const size = 0.35 + 0.65 * Math.min(1, Math.sqrt(Math.max(0, ha) / 2));
  return { r: look.ring * size * (0.12 + 0.88 * smooth(u)), a: Math.pow(1 - u, 1.4) };
}

/** The front ring: its radius and opacity (none before the wave starts or once it is over). */
export function frontRing(max: number, city: number, span: number): { r: number; a: number } | null {
  if (city <= 0.001 || city >= 0.999) return null;
  return { r: city * max * (1 + span), a: 0.55 * Math.sin(Math.PI * city) };
}

export const greenWaveNote = (lang: 'en' | 'ro', n: number) => lang === 'ro'
  ? `Unda verde: ${n} parcări la sol din OpenStreetMap (ODbL), fiecare cu un puls când frontul o atinge; ordinea după distanța de la cea mai mare parcare la sol din date e o punere în scenă, nu un calendar.`
  : `The green wave: ${n} surface car parks from OpenStreetMap (ODbL), each pulsing as the front reaches it; the order by distance from the largest surface car park in the data is staging, not a schedule.`;
