import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { nightCloudsOn } from './night-clouds';

// Without nightclouds=1 the night-cloud layer is not made at all.
describe('the night clouds', () => {
  it('are off without nightclouds=1 in the link', () => {
    expect(nightCloudsOn()).toBe(false);
  });
  it('are mounted in one place only, behind the flag', () => {
    const clouds = readFileSync(new URL('./scene/clouds.ts', import.meta.url), 'utf8');
    expect(clouds).toMatch(/const night = nightCloudsOn\(\) \? createNightClouds\(cloudMap\) : null;/);
    for (const f of ['./StartGlobe.tsx', './engine.ts', './start-view.ts', './city-markers.ts', './scene/globe-scene.ts', './scene/globe.ts']) expect(readFileSync(new URL(f, import.meta.url), 'utf8'), f).not.toMatch(/createNightClouds\(/);
  });
});
