import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = readFileSync(new URL('./volumes-layer.ts', import.meta.url), 'utf8');
describe('volumes facade moire', () => {
  it('fades the recess shading to its mean with distance', () => {
    expect(src).toContain('float recessShow = clamp(1.0 / (max(fw.x, fw.y) * 4.0) - 0.5, 0.0, 1.0);');
    expect(src).toContain('mix(recessMean, max(lintel, jamb), recessShow)');
    expect(src).not.toContain('(1.0 - 0.5 * max(lintel, jamb) * facing)');
  });
  it('box-filters the curtain wall spandrel', () => expect(src).not.toContain('step(fy, 0.22)'));
  it('lighter roof lawn', () => expect(src).toContain('vec3(0.68, 0.86, 0.42)'));
});
