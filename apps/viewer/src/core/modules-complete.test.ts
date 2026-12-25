// Every module in modules/ has the functions
// the app's panels call (the Inspector: stats, story, rows, listView, legend, layers). modules/ is outside the app's tsc
// project, so this test is where a missing one is caught.
import { describe, expect, it } from 'vitest';
import type { OdModule } from './module';

const files = import.meta.glob<{ default: OdModule }>(['../../../../modules/*/index.ts'], { eager: true });

describe('every module has what the panels call', () => {
  for (const [path, m] of Object.entries(files)) {
    const mod = m.default;
    if (!mod) continue;
    it(`${mod.id} (${path.split('/').slice(-2, -1)[0]})`, () => {
      for (const fn of ['layers', 'legend', 'rows', 'listView', 'stats', 'story'] as const) expect(typeof mod[fn], fn).toBe('function');
    });
  }
});
