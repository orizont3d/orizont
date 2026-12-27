import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { EXPORT_SIZE } from '../core/video-timeline';
import { safeInsets, type Format } from '../core/series-cards';
import { sourceRow } from './clip-layout';
import { counterBox, fieldBox, toggleBox } from './data-story/ask-field';
import { expandCustomMedia } from '@orizont3d/viewer/core/breakpoints';

const FORMATS: Format[] = ['16x9', '4x5', '9x16'];
type R = { x: number; y: number; w: number; h: number };
const apart = (a: R, b: R) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;

describe('The frame\'s boxes', () => {
  for (const f of FORMATS) it(f, () => {
    const [w, h] = EXPORT_SIZE[f], s = safeInsets(f), boxes = { field: fieldBox(w, h, f), counter: counterBox(w, h, f), toggle: toggleBox(w, h, f) };
    for (const [k, b] of Object.entries(boxes)) {
      expect(b.x, k).toBeGreaterThanOrEqual(s.left * w - 0.5); expect(b.x + b.w, k).toBeLessThanOrEqual(w - s.right * w + 0.5);
      expect(b.y, k).toBeGreaterThanOrEqual(s.top * h - 0.5); expect(b.y + b.h, k).toBeLessThan(sourceRow(w, h, f).y);
    }
    expect(apart(boxes.field, boxes.counter)).toBe(true);
    expect(apart(boxes.field, boxes.toggle)).toBe(true);
    expect(apart(boxes.counter, boxes.toggle)).toBe(true);
  });
});

describe('the search in the app (CSS)', () => {
  const css = expandCustomMedia(readFileSync(new URL('../index.css', import.meta.url), 'utf8'));
  it('its list and answer hang under the bar (not clipped), the answer scrolls, a phone gets it as a bottom sheet', () => {
    expect(css).toMatch(/\.top-hud > \.hud-cell\.hud-search \{ overflow: visible; \}/);
    expect(css).toMatch(/\.search-ask \{[^}]*max-height: min\(60vh, 560px\);[^}]*overflow-y: auto;/);
    expect(css).toMatch(/@media \(max-width: 599\.98px\) \{ \.search-ask \{ position: fixed;[^}]*max-height: 55vh;/);
  });
  it('only tokens: no colour written in the search\'s rules', () => {
    const rules = css.split('\n').filter((l) => /\.search-(input|mirror|part|ask)/.test(l));
    expect(rules.length).toBeGreaterThan(5);
    for (const l of rules) expect(l, l).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
  });
});
