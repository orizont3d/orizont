import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const SPEC = /(?:from\s*|import\(\s*|import\s+)['"]([^'"]+)['"]/g;

/** Every relative import (static, dynamic or inline type) of a file in core/, as a path under src/. */
export function relativeImports(file: string): string[] {
  const text = readFileSync(resolve(here, file), 'utf8');
  return [...text.matchAll(SPEC)].map((m) => m[1]).filter((s) => s.startsWith('.')).map((s) => resolve(here, dirname(file), s).replace(/^.*\/src\//, ''));
}

describe('the story model stays inside core/', () => {
  for (const file of ['types.ts', 'stories.ts', 'module.ts', 'story-card-types.ts', 'petition-labels.ts', 'core-entry.ts']) {
    it(`core/${file} imports only from core/`, () => {
      const outside = relativeImports(file).filter((p) => !p.startsWith('core/'));
      expect(outside).toEqual([]);
    });
  }
  it('story-card-types.ts holds types only', () => {
    const text = readFileSync(resolve(here, 'story-card-types.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    expect(text).not.toMatch(/^\s*export\s+(const|let|var|function|class|enum)\b/m);
  });
  it('the files that draw re-export the same names (every old import keeps working)', async () => {
    const hero = await import('../ui/hero-figure');
    const series = await import('./series-cards');
    expect(typeof hero.heroFigureAt).toBe('function');
    expect(series.CARD_KINDS).toContain('title');
  });
});
