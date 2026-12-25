// The wind's trails are cut at the disc in the fragment shader, from the trail's own ground position in the
// layer's local metres, the same in Play and in the export.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = readFileSync(new URL('./wind-flow-layer.ts', import.meta.url), 'utf8');
describe('the wind trails stay inside the disc', () => {
  it('the fragment discards beyond the disc radius, from the vertex ground position', () => {
    expect(src).toMatch(/vXY = position\.xy/);
    expect(src).toMatch(/if \(uDiscR > 0\.0 && length\(vXY - uDiscC\) > uDiscR\) discard;/);
  });
  it('the disc comes from the map (core/disc-clip.ts) every frame, none when the map has no disc', () => {
    expect(src).toMatch(/const d = discOf\(m\); if \(d\)/);
    expect(src).toMatch(/uDiscR\.value = 0/);
  });
});
