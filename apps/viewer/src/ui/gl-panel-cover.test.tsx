// @vitest-environment happy-dom
// Now it is opaque and, open, it stands in for the start's panel (hidden under it); a place's card stands in for the
// panel in turn. The keyboard is never left on something hidden: a focus in the start's panel comes to "Hide layers".
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { GlobeLayersPanel } from './GlobeLayersPanel';
import { layerRows } from '../core/global-layers';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
const NOW = new Date('2026-11-18T12:00:00Z');
const css = readFileSync('src/index.css', 'utf8');
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ''; });

const mount = (defaultOpen = true) => {
  const host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(createElement(GlobeLayersPanel, { lang: 'en', profile: 'public', rows: layerRows('public', new Set(['quakes']), false, {}, NOW, 'en'), table: [], now: NOW,
    slider: 0, onSlider: () => {}, onToggle: () => {}, defaultOpen })));
  return host.querySelector<HTMLButtonElement>('.gl-disclosure')!;
};
const startPanel = () => {
  const home = document.createElement('section');
  home.className = 'panel home';
  const sw = document.createElement('button');
  sw.textContent = 'Live layers';
  home.append(sw);
  document.body.append(home);
  return sw;
};

describe('the live layers panel over the start', () => {
  it('is opaque: its background is the base surface, a solid colour', () => {
    const rule = css.match(/^\.gl-panel \{([^}]*)\}/m)![1];
    expect(rule).toMatch(/background: var\(--surface-base\)/);
    expect(css).toMatch(/--surface-base: #[0-9a-f]{6};/);
  });
  it('open, it hides the start\'s panel under it; a place\'s card takes its own place in turn', () => {
    expect(css).toContain(':root:has(.gl-panel>.gl-body:not([hidden])):not(:has(.start-card)) .panel.home,:root:has(.start-card) .gl-panel { visibility: hidden; }');
  });
  it('a focus left on the start\'s switch comes to "Hide layers" when it opens', () => {
    const sw = startPanel();
    sw.focus();
    expect(document.activeElement).toBe(sw);
    const toggle = mount(true);
    expect(document.activeElement).toBe(toggle);
    expect(toggle.textContent).toContain('Hide layers');
  });
  it('folded, it leaves the focus where it is; with a place\'s card open, too', () => {
    const sw = startPanel();
    sw.focus();
    mount(false);
    expect(document.activeElement).toBe(sw);
    act(() => root!.unmount());
    root = null;
    const card = document.createElement('section');
    card.className = 'start-card panel';
    document.body.append(card);
    sw.focus();
    mount(true);
    expect(document.activeElement).toBe(sw);
  });
});
