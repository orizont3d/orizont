// The public build's stylesheet-in-a-script leaves without its comments; the rules stay.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CSS_IN_SCRIPT, dropBlockComments } from './public-css-comments.ts';

describe('public-css-comments', () => {
  it('drops every block comment, keeps the rules', () => {
    expect(dropBlockComments('a { b: c; }\n/* 24 Dec: a note\n on two lines */\n.d { e: f; }')).toBe('a { b: c; }\n\n.d { e: f; }');
  });
  it('the module it reads has no block comment outside its stylesheet text, so nothing else changes', () => {
    const file = join(import.meta.dirname, '../src/ui/simple-ui-css.ts');
    expect(CSS_IN_SCRIPT.test(file)).toBe(true);
    const src = readFileSync(file, 'utf8');
    const out = dropBlockComments(src);
    expect(out).not.toMatch(/\/\*|\*\//);
    // every comment it drops sits inside the template text (no code between `/*` and `*/`)
    for (const m of src.matchAll(/\/\*[\s\S]*?\*\//g)) expect(m[0]).not.toMatch(/\bexport\b|\breturn\b|=>/);
  });
});
