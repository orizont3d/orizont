import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fxOf } from './fx';
import { DISCREET_LABEL_GRAY, isPostedTheme } from './fx/defaults/labels';
import { discreetHalo, suburbFilter, suburbPaint } from '../map/place-labels';
import type { Theme } from './types';

const DIR = new URL('../../../../themes/', import.meta.url);
const THEMES = readdirSync(DIR).filter((d) => existsSync(new URL(`${d}/theme.json`, DIR))).sort();
const load = (d: string) => JSON.parse(readFileSync(new URL(`${d}/theme.json`, DIR), 'utf8')) as Theme;

describe('discreet district labels', () => {
  it('no neighborhood label with a box in a theme that is not a posted copy', () => {
    const boxed = THEMES.filter((d) => !d.endsWith('-posted')).filter((d) => fxOf(load(d)).labels.boxes !== false);
    expect(boxed).toEqual([]);
  });
  it('the posted copies keep the look they were posted with', () => {
    const posted = THEMES.filter((d) => d.endsWith('-posted'));
    expect(posted.length).toBeGreaterThan(0);
    for (const d of posted) {
      const t = load(d);
      expect(isPostedTheme(t), d).toBe(true);
      // their own labels block where they had one (manga: already quiet), else the boxes from zoom 11
      if (!t.fx?.labels) expect({ boxes: fxOf(t).labels.boxes, minzoom: fxOf(t).labels.minzoom, opacity: fxOf(t).labels.opacity }, d).toEqual({ boxes: true, minzoom: 11, opacity: 1 });
    }
  });
  it('civic: gray #6b7076 at 70 %, thin white halo, no box, from zoom 12, only the larger districts', () => {
    const civic = load('civic');
    const p = suburbPaint(civic);
    expect(p['text-color']).toBe(DISCREET_LABEL_GRAY);
    expect(p['text-opacity']).toBe(0.7);
    expect(p['icon-opacity']).toBe(0);
    expect(p['text-halo-color']).toBe(civic.mode === 'dark' ? civic.palette.bg : '#ffffff');
    expect(p['text-halo-width']).toBe(1);
    expect(fxOf(civic).labels.minzoom).toBe(12);
    expect(JSON.stringify(suburbFilter(civic))).toContain('["suburb"]');
    expect(JSON.stringify(suburbFilter(load('civic-posted')))).toContain('neighbourhood');
    expect(discreetHalo({ ...civic, mode: 'dark' } as Theme)).toBe(civic.palette.bg);
  });
});
