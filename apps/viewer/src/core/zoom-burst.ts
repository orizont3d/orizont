// The zoom burst: short radial streaks for about half a second as the camera drops from the globe to a city, as a
// lens zooming in. Pure numbers here (the streaks of a moment); off under reduced motion.
export const BURST_S = 0.55;

export interface Streak { angle: number; from: number; to: number; alpha: number }

/** The streaks at `t` seconds into the burst: fixed angles (seeded), sliding outwards, fading in then out. */
export function burstAt(t: number, n = 48): Streak[] {
  if (t < 0 || t > BURST_S) return [];
  const k = t / BURST_S, fade = Math.sin(Math.PI * k);
  return Array.from({ length: n }, (_, i) => {
    const r = ((i * 2654435761) % 1000) / 1000;
    const from = 0.25 + 0.5 * k + 0.15 * r;
    return { angle: (i / n) * Math.PI * 2 + r * 0.1, from, to: Math.min(1.1, from + 0.12 + 0.25 * k), alpha: fade * (0.25 + 0.35 * r) };
  });
}
