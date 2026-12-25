// The start globe opens on the Atlantic with both cities in frame; its city labels are near white on a dark
// halo, AA even at their night opacity over the brightest day ground, and one line (Cluj-Napoca keeps its hyphen).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrast } from './color';
import { GLOBE_VIEW } from './initial-state';
import { GLOBE_LOOK } from '../ui/globe-skin';

describe('the start globe', () => {
  it('opens on the Atlantic, between Manhattan and Cluj', () => {
    expect([GLOBE_VIEW.lng, GLOBE_VIEW.lat]).toEqual([-32, 25]);
    expect(GLOBE_VIEW.lng).toBeGreaterThan(-74) ; expect(GLOBE_VIEW.lng).toBeLessThan(23.6);
  });
  it('writes the cities near white on the halo, AA, on one line', () => {
    expect(contrast(GLOBE_LOOK.labelStrong, GLOBE_LOOK.space)).toBeGreaterThanOrEqual(4.5);
    // At the night opacity (0.92) blended over the halo, still AA.
    const mix = (a: string, k: number, b: string) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * k + parseInt(b.slice(i, i + 2), 16) * (1 - k)).toString(16).padStart(2, '0')).join('')}`;
    expect(contrast(mix(GLOBE_LOOK.labelStrong, 0.92, GLOBE_LOOK.space), GLOBE_LOOK.space)).toBeGreaterThanOrEqual(4.5);
    const src = readFileSync(new URL('../map/home-globe.ts', import.meta.url), 'utf8');
    expect(src).toContain("'text-max-width': 30");
    expect(src).toContain("'text-halo-width': 2.4");
  });
});
