// The driving challenge: START and FINISH at two real places of the city (from place.json), the clock starting when
// the car first moves and stopping inside the finish gate; R restarts. Local only (a best time kept in this
// browser), no online leaderboard. Pure state here.
import type { Challenge, Gate } from './story-card-types';
export type { Challenge, Gate };
export const GATE_M = 30;

export type Race = { phase: 'ready' } | { phase: 'running'; t0: number } | { phase: 'done'; seconds: number };

/** The next race state from the car's speed (m/s), its distance to the finish (m) and the time (s). */
export function stepRace(r: Race, speed: number, toFinish: number, t: number): Race {
  if (r.phase === 'ready') return speed > 1 ? { phase: 'running', t0: t } : r;
  if (r.phase === 'running') return toFinish <= GATE_M ? { phase: 'done', seconds: t - r.t0 } : r;
  return r;
}

/** Metres and a compass word to the finish, for the readout (no map line needed). */
export function towards(dx: number, dy: number, lang: 'ro' | 'en'): string {
  const d = Math.hypot(dx, dy), b = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
  const dirs = lang === 'ro' ? ['N', 'NE', 'E', 'SE', 'S', 'SV', 'V', 'NV'] : ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const where = dirs[Math.round(b / 45) % 8];
  return d >= 1000 ? `${(d / 1000).toFixed(1)} km ${where}` : `${Math.round(d)} m ${where}`;
}
