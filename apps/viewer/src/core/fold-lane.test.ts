// The right panel's fold button sat on the labeled rail ("Data" cut to "D"). With the bar (the new layout) a
// lane is kept free between the panel and the rail; the button never overlaps a rail button.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COLUMN_AT, FOLD_BAR_W, FOLD_LANE, foldBarCss, rightLane } from './panel-fold';

describe('the fold button keeps clear of the rail', () => {
  for (const w of [1280, 1920, 2560]) {
    it(`at ${w} px: the open right button and the rail buttons do not overlap, 44 px target`, () => {
      const { button, rail } = rightLane(COLUMN_AT[w]);
      expect(button.far - button.near).toBeGreaterThanOrEqual(44);
      // distances from the right edge: the rail starts further left than the button ends, with a gap
      expect(rail.near).toBeGreaterThan(button.far);
      expect(rail.near - button.far).toBeGreaterThanOrEqual(4);
    });
  }
  it('the bar stylesheet moves the rail, the tool column and the weather card by the lane', () => {
    const css = foldBarCss();
    expect(FOLD_LANE).toBe(FOLD_BAR_W + 8);
    expect(css).toContain(`.od-panels { right: calc(var(--inspector-width) + var(--gutter) + var(--space-3) + ${FOLD_LANE}px); }`);
    expect(css).toMatch(/:not\(\.is-narrow\):not\(\.layers-hidden\) \.tool-column/);
    expect(css).toContain(`+ 52px + ${FOLD_LANE}px); }`);
    expect(css).not.toMatch(/transition|animation/);
  });
  it('the rail buttons take the width their names need (no fixed 64 px that cut "More tools")', () => {
    const rail = readFileSync(new URL('../ui/ToolPanels.styles.css', import.meta.url), 'utf8');
    const rule = /\.od-nav-button \{([^}]*)\}/.exec(rail)![1];
    expect(rule).toContain('width: 100%');
    expect(rule).toContain('min-width: 64px');
    expect(rule).toContain('max-width: 128px');
    expect(rule).toContain('min-height: 48px');
  });
});
