import { describe, expect, it } from 'vitest';
import { simpleUiCss } from './simple-ui-css';

describe('the simple interface stylesheet', () => {
  it('keeps a closed bottom sheet and the place menu out of the page', () => {
    const css = simpleUiCss();
    expect(css).toMatch(/\.od-sheet\.sheet\[hidden\][^{]*\{\s*display:\s*none/);
    expect(css).toMatch(/\.place-switch-pop\[hidden\][^{]*\{\s*display:\s*none/);
  });
  it('gives every class it shows with a display rule and that is toggled by `hidden` a [hidden] rule', () => {
    const css = simpleUiCss();
    for (const cls of ['.od-sheet.sheet', '.od-tools-menu']) expect(css).toContain(`${cls}[hidden]`);
  });
  // The start's "Start here" stands above the globe's credit and signature, 34 px at least
  it('the public start\'s "Start here" stands at the right, above the start\'s foot (34 px at least)', () => {
    expect(simpleUiCss()).toContain('.app-shell.is-home .od-start[data-public] { left: auto; right: var(--gutter); bottom: max(34px, calc(var(--od-start-foot-h, 26px) + 8px)); }');
  });
  // The public build's actions in the interface face; a full build keeps its chips
  it('the public build\'s actions are 14 px, capital first; a full build\'s chips are untouched', () => {
    const rule = 'html:root .chip { font: 500 14px var(--font-ui); letter-spacing: 0; text-transform: none; }';
    expect(simpleUiCss(true)).toContain(rule);
    expect(simpleUiCss(false)).not.toContain('html:root .chip');
  });
  it('the brand\'s two lines fit the wide bar, and the place button keeps a 44 px target', () => {
    const css = simpleUiCss();
    // the wide bar: from the large breakpoint
    const wide = [...css.matchAll(/@media \(min-width: 1200px\) \{([\s\S]*?)\n\}/g)].map((m) => m[1]).find((b) => b.includes('.brand-line')) ?? '';
    expect(wide).toContain('.top-hud.is-simple > .brand > div { display: flex; flex-wrap: wrap;');
    expect(wide).toContain('.top-hud.is-simple > .brand .brand-line { flex: 1 0 100%; display: flex;');
    const btnH = Number(/\.brand \.place-switch-btn \{[^}]*min-height: (\d+)px/.exec(wide)?.[1]);
    const reach = Number(/\.brand \.place-switch-btn::before \{[^}]*inset: -(\d+)px/.exec(wide)?.[1]);
    const hud = 64, pad = 10, nameRow = 16 * 1.25;
    expect(nameRow + btnH).toBeLessThanOrEqual(hud - 2 * pad);
    expect(btnH + 2 * reach).toBeGreaterThanOrEqual(44);
  });
});
