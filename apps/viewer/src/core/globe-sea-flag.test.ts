// C-18: the sea on the small globe's dark face is behind ?f=mare-glob, off by default; off, the mask is not requested.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { GLOBE_SEA_FLAG, globeSeaOn } from './globe-sea-flag';

const here = dirname(fileURLToPath(import.meta.url));

describe('globe sea flag (C-18)', () => {
  it('is off by default', () => { expect(GLOBE_SEA_FLAG.enabled).toBe(false); });
  it('is on only with ?f=mare-glob', () => {
    expect(globeSeaOn('')).toBe(false);
    expect(globeSeaOn('?f=poduri')).toBe(false);
    expect(globeSeaOn('?f=mare')).toBe(false);
    expect(globeSeaOn('?m=mare-glob')).toBe(false);
    expect(globeSeaOn('?f=mare-glob')).toBe(true);
    expect(globeSeaOn('?f=poduri,mare-glob')).toBe(true);
    expect(globeSeaOn('?f=poduri&f=mare-glob')).toBe(true);
  });
  it('off, the globe neither fetches the water mask nor passes a sea value', () => {
    const src = readFileSync(join(here, '../ui/mini-globe-draw.ts'), 'utf8');
    expect(src).toMatch(/GLOBE_SEA_FLAG\.enabled \? read\(`\$\{base\}textures\/earth-water\.png`\) : null/);
    expect(src).toMatch(/water \? sample\(water, ll\[0\], ll\[1\], 1\)\[0\] : 0/);
    expect(readFileSync(join(here, '../app/link-flags.ts'), 'utf8')).toContain('GLOBE_SEA_FLAG.enabled = globeSeaOn(');
  });
});
