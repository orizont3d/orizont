// Selective bloom on the map (M5, catalogue B1): only the light meshes (lit windows, traffic lights, lamps, the car's
// beams and trails) are drawn again into a small offscreen target, passed through a bright-pass and a separable
// Gaussian blur, and added back over the map. The maths of the kernel and the defaults live here; the GL work is in
// three/bloom-layer.ts.

export interface Bloom { enabled: boolean; strength: number; radius: number; threshold: number; resolution: number }
export const BLOOM: Bloom = { enabled: false, strength: 0.8, radius: 0.5, threshold: 0.2, resolution: 0.5 };

/** Normalised one-sided Gaussian weights for a separable blur: index 0 is the centre tap. */
export function gaussianKernel(taps = 9, sigma = 0): number[] {
  const n = Math.max(1, Math.round(taps));
  const half = (n - 1) / 2;
  const s = sigma > 0 ? sigma : Math.max(0.5, half / 2);
  const w: number[] = [];
  for (let i = 0; i <= half; i++) w.push(Math.exp(-(i * i) / (2 * s * s)));
  const total = w[0] + 2 * w.slice(1).reduce((a, b) => a + b, 0);
  return w.map((v) => v / total);
}

/** The texel step of the blur for a radius token (0..1) at a target width: up to 3 texels wide at radius 1. */
export function blurStep(radius: number, targetWidth: number): number {
  return (Math.max(0, Math.min(1, radius)) * 3 + 0.5) / Math.max(1, targetWidth);
}
