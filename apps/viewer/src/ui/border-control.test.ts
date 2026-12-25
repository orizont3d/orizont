// The outline of a control is 3:1 or more against the base surface in every theme with UI tokens. The token is the
// theme's muted text mixed 80 % into its base surface (src/index.css); this test does the same sRGB mix and the WCAG
// contrast for each theme file.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const THEMES = new URL('../../../../themes/', import.meta.url);
const hex = (c: string): number[] => { const h = c.replace('#', ''); const f = h.length === 3 ? h.split('').map((x) => x + x).join('') : h; return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16)); };
const lum = (c: number[]) => { const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!; };
const ratio = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };
const mix = (a: number[], b: number[], p: number) => a.map((v, i) => v * p + b[i]! * (1 - p));

function tokens(o: unknown): Record<string, string> | null {
  if (!o || typeof o !== 'object') return null;
  const r = o as Record<string, unknown>;
  if (typeof r['text-muted'] === 'string' && typeof r['surface-base'] === 'string') return r as Record<string, string>;
  for (const v of Object.values(r)) { const t = tokens(v); if (t) return t; }
  return null;
}

describe('the control outline token (L7)', () => {
  const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
  it('is the muted text mixed 80 % into the base surface, on the public build\'s buttons', () => {
    expect(css).toMatch(/--border-control: color-mix\(in srgb, var\(--text-muted\) 80%, var\(--surface-base\)\)/);
    expect(css).toMatch(/\.chip, \.segmented button, [^{]*\{[^}]*border: 1px solid var\(--border-control\)/);
    expect(css).toMatch(/\.home-place \{[^}]*border: 1px solid var\(--border-control\)/);
  });
  it('reaches 3:1 against the base surface in every theme with UI tokens', () => {
    const ids = readdirSync(THEMES).filter((d) => existsSync(new URL(`${d}/theme.json`, THEMES)));
    let checked = 0;
    for (const id of ids) {
      const t = tokens(JSON.parse(readFileSync(new URL(`${id}/theme.json`, THEMES), 'utf8')));
      if (!t || !t['text-muted']!.startsWith('#') || !t['surface-base']!.startsWith('#')) continue;
      const bg = hex(t['surface-base']!);
      expect(ratio(mix(hex(t['text-muted']!), bg, 0.8), bg), id).toBeGreaterThanOrEqual(3);
      checked++;
    }
    expect(checked).toBeGreaterThanOrEqual(20);
  });
});
