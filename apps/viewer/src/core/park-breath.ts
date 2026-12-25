// The car parks and their sizes are OpenStreetMap's (ODbL); the breathing is a look. Pure.
import { clamp01 } from './park-fx-common';

export interface ParkBreathLook { enabled: boolean; /** Glow size (m) for a 1 ha car park (by the square root of the area). */ size: number; period: number; color: string; strength: number }
export const PARK_BREATH: ParkBreathLook = { enabled: false, size: 140, period: 5, color: '#9be07a', strength: 0.45 };

/** A car park's glow at stage `city` and time t: size (m) and opacity (0 until the wave has passed it). */
export function breathOf(d: number, max: number, ha: number, city: number, t: number, look: Pick<ParkBreathLook, 'size' | 'period' | 'strength'>, span = 0.16): { size: number; a: number } {
  const passed = clamp01((clamp01(city) * max * (1 + span) - d) / Math.max(1, span * max) - 0.5);
  const b = 0.5 + 0.5 * Math.sin((t / look.period - d / 4000) * Math.PI * 2);
  return { size: look.size * Math.sqrt(Math.max(0.05, ha)) * (0.85 + 0.3 * b), a: passed * look.strength * (0.45 + 0.55 * b) };
}

export const parkBreathNote = (lang: 'en' | 'ro') => lang === 'ro' ? 'Parcările devenite verzi „respiră”: o lumină care pulsează, doar un aspect.' : 'The car parks turned green "breathe": a pulsing glow, a look only.';
