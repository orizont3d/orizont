import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The start and only=map at the same moment show the same clouds. The shell's angle
// is a function of the moment, the same in every mode; no branch on only=map anywhere in the scene.
describe('the start globe\'s clouds in every mode', () => {
  const clouds = readFileSync(new URL('./scene/clouds.ts', import.meta.url), 'utf8');
  it('turn by the moment, not by the time since the page loaded', () => {
    expect(clouds).toMatch(/rotation\.y = \(at \* speed\)/);
    expect(clouds).not.toMatch(/rotation\.y \+= delta/);
  });
  it('do not depend on only=map', () => {
    for (const f of ['./scene/clouds.ts', './scene/globe.ts', './scene/globe-scene.ts', './scene/effects.ts', './engine.ts', './StartGlobe.tsx']) expect(readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, ''), f).not.toMatch(/only=map|onlyMap|bare/);
  });
});
