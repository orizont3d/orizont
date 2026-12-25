// The start globe's second phase (the "could be made" count, the last zone, the hover state) is behind
// ?f=glob-f2, off by default; off, nothing is asked, stored or read and the globe's labels are as before.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { GLOBE_F2, GLOBE_F2_FLAG, globeF2On } from './globe-f2-flag';

const here = dirname(fileURLToPath(import.meta.url));
const src = (p: string) => readFileSync(join(here, p), 'utf8');

describe('globe F2 flag', () => {
  it('is off by default', () => { expect(GLOBE_F2_FLAG.enabled).toBe(false); });
  it('is on only with ?f=glob-f2', () => {
    expect(globeF2On('')).toBe(false);
    expect(globeF2On('?f=poduri')).toBe(false);
    expect(globeF2On('?f=glob')).toBe(false);
    expect(globeF2On('?m=glob-f2')).toBe(false);
    expect(globeF2On('?f=glob-f2')).toBe(true);
    expect(globeF2On('?f=howto,glob-f2')).toBe(true);
    expect(globeF2On('?f=howto&f=glob-f2')).toBe(true);
  });
  it('opening by the address is not built', () => { expect(GLOBE_F2.byIp).toBe(false); });
  it('is read once in app/link-flags.ts', () => {
    expect(src('../app/link-flags.ts')).toContain('GLOBE_F2_FLAG.enabled = globeF2On(');
  });
  it('off: the count is not asked for, the last zone is neither stored nor read, the labels keep their class', () => {
    // the count: asked only with the flag, and the start screen gets no `f2` without it
    expect(src('../app/use-start-possible.ts')).toMatch(/if \(!GLOBE_F2_FLAG\.enabled\) return;/);
    expect(src('../app/HomeScreen.tsx')).toMatch(/f2: GLOBE_F2_FLAG\.enabled \? /);
    // the last zone: stored only with the flag, read only with the flag
    expect(src('../app/use-home-globe.ts')).toMatch(/if \(!GLOBE_F2_FLAG\.enabled \|\| /);
    expect(src('./initial-state.ts')).toMatch(/globeF2On\(search\) && plainVisit\(search\)/);
    // the hover state: every rule of it is under the class only the flag adds
    expect(src('../../../../packages/story-scene/src/start/globe-start/city-labels.tsx')).toContain("GLOBE_F2_FLAG.enabled ? 'sg-city-labels is-f2' : 'sg-city-labels'");
    const css = src('../../../../packages/story-scene/src/start/globe-start/start-globe.css').split('\n').filter((l) => l.includes('is-f2'));
    expect(css.length).toBeGreaterThan(0);
    for (const l of css) expect(l.trimStart().startsWith('.sg-city-labels.is-f2') || l.includes('{ .sg-city-labels.is-f2')).toBe(true);
  });
});
