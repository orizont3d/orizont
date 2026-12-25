// The day's points as glossy spheres: each point the map draws for the active layers becomes a small polished
// ball (clearcoat, soft studio reflections), standing in the scene in front of and behind the title in the scene
// (135). A poster look, off by default; the points are the layers' own.
export interface GlossLook { enabled: boolean; color: string; radius: number; max: number; pill: boolean }
export const GLOSS: GlossLook = { enabled: false, color: '', radius: 14, max: 400, pill: true };

/** The poster's pill: "Ziua 01/30 · Points" (no day number for a tour). */
export function pillText(day: number, challenge: string, lang: 'ro' | 'en'): string {
  return day > 0 ? `${lang === 'ro' ? 'Ziua' : 'Day'} ${day}/30 · ${challenge}` : challenge;
}

/** Up to `max` points, spread evenly through the list (not just the first ones), each once. */
export function thinPoints(pts: [number, number][], max: number): [number, number][] {
  const seen = new Set<string>(), uniq = pts.filter((p) => { const k = `${p[0].toFixed(6)},${p[1].toFixed(6)}`; if (seen.has(k)) return false; seen.add(k); return true; });
  if (uniq.length <= max) return uniq;
  const step = uniq.length / max;
  return Array.from({ length: max }, (_, i) => uniq[Math.floor(i * step)]);
}
