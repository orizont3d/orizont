// The minimal particle engine's numbers (three/particles.ts draws): one system = one draw of N soft points,
// each particle a function of its seed and the clock (age = fract(seed + t / life)), born at its emitter, carried by a
// drift and a rise, spread by a per-particle jitter, fading with age. The same formula here (tests, the CPU twin) and
// in the vertex shader. Deterministic on the export clock; reduced motion freezes the clock; the count follows the
// quality level (particleCount). Kinds: exhaust (a short warm-grey puff rising behind a vehicle), dust (a low beige
// cloud that spreads), leaf (a slow fall with a sway), rain (a fast fall, for a rain-ready system; the map's rain layer
// stays its own).
export type ParticleKind = 'exhaust' | 'dust' | 'leaf' | 'rain';
export interface ParticleSpec {
  kind: ParticleKind;
  /** The particles at full quality. */
  max: number;
  /** Life (s), size at birth (m) and at death (m), the rise (m/s, negative = fall), the drift (m/s east, north), the
   *  spread (m, a jitter around the emitter), the opacity at birth, the colour. */
  life: number; size0: number; size1: number; rise: number; drift: [number, number]; spread: number; opacity: number; color: string;
}
export const PARTICLE_PRESETS: Record<ParticleKind, ParticleSpec> = {
  exhaust: { kind: 'exhaust', max: 1500, life: 1.6, size0: 0.25, size1: 1.1, rise: 0.5, drift: [0.3, 0.1], spread: 0.25, opacity: 0.35, color: '#9a9690' },
  dust: { kind: 'dust', max: 1200, life: 2.2, size0: 0.4, size1: 1.8, rise: 0.25, drift: [0.6, 0.2], spread: 0.6, opacity: 0.28, color: '#c9bb9a' },
  leaf: { kind: 'leaf', max: 2000, life: 6, size0: 0.18, size1: 0.18, rise: -0.9, drift: [0.8, 0.3], spread: 1.5, opacity: 0.95, color: '#c47a2a' },
  rain: { kind: 'rain', max: 4000, life: 0.8, size0: 0.08, size1: 0.08, rise: -9, drift: [1.5, 0.5], spread: 6, opacity: 0.5, color: '#cfd8e0' },
};
/** The particles drawn at a quality level (map/quality.ts: 0 full, 3 lowest): all, 60 %, 30 %, none. */
export const particleCount = (max: number, level: number) => Math.round(max * ([1, 0.6, 0.3, 0][Math.max(0, Math.min(3, level | 0))] ?? 0));
/** A stable 0..1 hash of a particle's index and a salt (the shader's own). */
export function pHash(i: number, salt: number): number {
  let h = (Math.imul(i | 0, 374761393) ^ Math.imul(salt | 0, 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** The CPU twin of the vertex shader: particle i of a system at time t, born at `origin`. */
export function particleAt(spec: ParticleSpec, i: number, t: number, origin: [number, number, number]): { x: number; y: number; z: number; size: number; alpha: number; age: number } {
  const seed = pHash(i, 1), jx = pHash(i, 2) - 0.5, jy = pHash(i, 3) - 0.5, jz = pHash(i, 4);
  const age = (seed + t / spec.life) % 1;
  const s = age * spec.life;
  const sway = spec.kind === 'leaf' ? Math.sin(s * 2.1 + seed * 6.28) * 0.6 : 0;
  return {
    x: origin[0] + jx * spec.spread + spec.drift[0] * s + sway,
    y: origin[1] + jy * spec.spread + spec.drift[1] * s,
    z: Math.max(0, origin[2] + jz * spec.spread * 0.3 + spec.rise * s),
    size: spec.size0 + (spec.size1 - spec.size0) * age,
    alpha: spec.opacity * (spec.kind === 'leaf' || spec.kind === 'rain' ? 1 : 1 - age) * Math.min(1, age * 8),
    age,
  };
}
