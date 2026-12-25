// SPDX-License-Identifier: Apache-2.0
// The start globe's parity gate. In the private repository a missing examples folder fails (MAP_STORIES_EXAMPLES, else
// beside it in ~/suns/work/orizont3d); the public copy, which has no examples beside it, skips.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = resolve(HERE, '../../../..');
const APP = join(ROOT, 'apps/viewer/src');
const EXAMPLES = process.env.MAP_STORIES_EXAMPLES ?? resolve(ROOT, '../../../../orizont3d/maplibre-story-examples');
const PRIVATE = existsSync(join(ROOT, 'tools/public-export/rules.json'));
const SOURCE = join(EXAMPLES, 'campaign/SOURCE.json');
const sha = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex');

describe('the start globe and its ring: one copy, in this package', () => {
  it('the app keeps no copy of its own (the files moved here)', () => {
    for (const f of ['globe-start', 'ui/StartRing.tsx', 'ui/start-ring.css', 'core/end-card.ts', 'core/start-ring-layout.ts'])
      expect(existsSync(join(APP, f)), `apps/viewer/src/${f}`).toBe(false);
  });

  it('the app\'s start screen mounts these files', () => {
    const lazy = readFileSync(join(APP, 'app/lazy-views.ts'), 'utf8');
    expect(lazy).toContain("import('@od/story-scene/start/globe-start/StartGlobe')");
    expect(lazy).toContain("import('@od/story-scene/start/ui/StartRing')");
  });
});

describe.skipIf(!existsSync(SOURCE) && !PRIVATE)('the campaign page on the globe is built from these files', () => {
  it('the examples\' campaign page is there (the gate does not skip in the private repository)', () => {
    expect(existsSync(SOURCE), `${SOURCE} is missing`).toBe(true);
  });

  it('each package file it was built from is this folder\'s, byte for byte (else build it again)', () => {
    const built = JSON.parse(readFileSync(SOURCE, 'utf8')) as { package: string; files: Record<string, string> };
    expect(built.package).toBe('packages/story-scene/src/start');
    const files = Object.keys(built.files);
    // the globe and the ring at least (their stylesheets and the engine with them)
    for (const f of ['globe-start/StartGlobe.tsx', 'globe-start/engine.ts', 'globe-start/start-globe.css', 'ui/StartRing.tsx', 'ui/start-ring.css', 'core/start-ring-layout.ts', 'core/end-card.ts'])
      expect(files, f).toContain(f);
    const stale = files.filter((f) => !existsSync(join(HERE, f)) || sha(join(HERE, f)) !== built.files[f]);
    expect(stale, 'changed since the page was built').toEqual([]);
  });
});
