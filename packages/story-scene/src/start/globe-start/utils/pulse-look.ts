// The look of a city's pulse (city-markers.ts): a magnitude and a depth, read as a quake's, give the glow's intensity,
// the marker's scale, the pulse speed and the colour.
export type PulseLook = {
  intensity: number;
  scale: number;
  color: [number, number, number];
  pulseSpeed: number;
};

export function pulseLook(
  magnitude: number,
  depth: number
): PulseLook {
  const magNorm = Math.min(Math.max(magnitude / 7, 0), 1);
  const depthNorm = Math.min(depth / 700, 1);

  return {
    intensity: 0.5 + magNorm * 1.5,
    scale: 0.6 + magNorm * 1.2,
    pulseSpeed: 0.8 + magNorm * 2.0,
    color:
      depthNorm < 0.3
        ? [1.2, 0.4, 0.1]
        : depthNorm < 0.6
          ? [1.0, 0.2, 0.2]
          : [0.6, 0.1, 0.4],
  };
}
