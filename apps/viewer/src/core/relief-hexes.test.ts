import { describe, expect, it } from 'vitest';
import { renderRelief } from './relief-analysis';

describe('the heights as hexagons', () => {
  it('runs on across tiles: two halves drawn apart equal the whole', () => {
    const w = 64, ht = 32;
    const flat = (n: number) => new Float32Array(n).fill(400);
    const whole = renderRelief('hexes', flat(w * ht), w, ht, 10, 14, [128, 64]);
    const left = renderRelief('hexes', flat(32 * ht), 32, ht, 10, 14, [128, 64]);
    const right = renderRelief('hexes', flat(32 * ht), 32, ht, 10, 14, [160, 64]);
    for (let y = 0; y < ht; y++) {
      expect([...whole.slice((y * w) * 4, (y * w + 32) * 4)]).toEqual([...left.slice(y * 32 * 4, (y + 1) * 32 * 4)]);
      expect([...whole.slice((y * w + 32) * 4, (y * w + 64) * 4)]).toEqual([...right.slice(y * 32 * 4, (y + 1) * 32 * 4)]);
    }
  });
  it('draws the edges darker than the faces', () => {
    const px = renderRelief('hexes', new Float32Array(32 * 32).fill(400), 32, 32, 10, 14);
    const reds = new Set<number>();
    for (let k = 0; k < 32 * 32; k++) reds.add(px[k * 4]);
    expect(reds.size).toBe(2);
  });
});
