import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { okDistance, parseHex, simulateCvd, type Deficiency } from '../src/core/color';

const root = resolve(__dirname, '../../..');
export const CAMPAIGN_THEMES = ['noapte', 'civic', 'wireframe', 'blueprint', 'editorial', 'macheta'];
const EYES: Deficiency[] = ['protanopia', 'deuteranopia', 'tritanopia'];
const APART = 0.08; // OKLab: two role colours closer than this read as one at a glance

// Named, with why:
const KNOWN: Record<string, string> = {
  'wireframe live/sun': 'monochrome on purpose: one yellow object per frame carries the accent, not the role tokens',
};

const themeOf = (id: string) => JSON.parse(readFileSync(join(root, 'themes', id, 'theme.json'), 'utf8'));
function roles(id: string) {
  const t = themeOf(id), ui = t.ui ?? {};
  return { live: ui['accent-primary'] ?? t.palette.accent, sun: ui.sun, life: ui.life, ground: ui['surface-map'] ?? t.palette.bg } as Record<string, string | undefined>;
}
const worst = (a: string, b: string) => Math.min(...EYES.map((d) => okDistance(simulateCvd(a, d)!, simulateCvd(b, d)!)));

describe('the campaign themes\' role colours for every eye', () => {
  for (const id of CAMPAIGN_THEMES) {
    it(`${id}: live, sun, life and the ground stay apart`, () => {
      const r = roles(id);
      const pairs = [['live', 'sun'], ['life', 'sun'], ['life', 'live'], ['sun', 'ground'], ['live', 'ground']] as const;
      const report: string[] = [];
      for (const [a, b] of pairs) {
        const x = r[a], y = r[b];
        if (!x || !y || !parseHex(x) || !parseHex(y)) continue;
        const d = worst(x, y);
        report.push(`${a}/${b} ${x}/${y}: ${d.toFixed(3)}`);
        const known = KNOWN[`${id} ${a}/${b}`];
        if (known) expect(d, `${id} ${a}/${b} is now apart: take it off KNOWN`).toBeLessThan(APART);
        else expect(d, `${id} ${a} ${x} vs ${b} ${y}`).toBeGreaterThanOrEqual(APART);
      }
      if (process.env.DEBUG_CVD) console.log(`${id}: ${report.join('; ')}`);
    });
  }
});
