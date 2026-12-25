// @vitest-environment happy-dom
// The chosen building's card with its actions in one row under the name, each with its text, 44 px targets: "Profile
// from here", "Copy link" (through the license gate) and, only where the build has the tool, "What can be seen". A
// copied link is said in a polite status line.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { Map as MLMap } from 'maplibre-gl';
import { BuildingSelection } from './BuildingSelection';
import { places } from '../core/config';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null, host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = host = null; vi.unstubAllGlobals(); });
const map = { getZoom: () => 16, getBearing: () => 0, getPitch: () => 50 } as unknown as MLMap;
const chosen = { list: [{ props: { id: 'ov/1', name: 'Palatul Bánffy' }, at: [23.589, 46.77] as [number, number] }], i: 0 };

function mount(onSeen?: (at: [number, number]) => void, calls: { profile: unknown[]; closed: number } = { profile: [], closed: 0 }) {
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  act(() => root!.render(createElement(BuildingSelection, { chosen, setChosen: () => { calls.closed++; }, map, lang: 'en', onProfile: (at: [number, number]) => calls.profile.push(at), onSeen, mods: [], place: places['cluj-napoca'] })));
  return { h: host, calls };
}
const names = (h: HTMLElement) => [...h.querySelectorAll('.bld-actions .bld-act')].map((b) => b.textContent);

describe('the chosen building\'s actions', () => {
  it('one named row under the card\'s name: Profile from here, Copy link; no "What can be seen" without the tool', () => {
    const { h } = mount();
    const row = h.querySelector('.building-card .bld-actions')!;
    expect(row.getAttribute('role')).toBe('group');
    expect(row.getAttribute('aria-label')).toBe('Actions for Palatul Bánffy');
    expect(row.previousElementSibling?.classList.contains('ride-head')).toBe(true);
    expect(names(h)).toEqual(['Profile from here', 'Copy link']);
  });
  it('with the tool (a full build), "What can be seen" too; Profile closes the card and starts the profile there', () => {
    const { h, calls } = mount(() => {});
    expect(names(h)).toEqual(['Profile from here', 'What can be seen', 'Copy link']);
    act(() => h.querySelector<HTMLButtonElement>('.bld-act')!.click());
    expect(calls.profile).toEqual([[23.589, 46.77]]);
    expect(calls.closed).toBe(1);
  });
  it('Copy link says so in a polite status line', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    const { h } = mount();
    await act(async () => { [...h.querySelectorAll<HTMLButtonElement>('.bld-act')].find((b) => b.textContent === 'Copy link')!.click(); });
    expect(writeText).toHaveBeenCalledTimes(1);
    // centered on the building, the zoom at least 17, the tilt kept
    expect(String((writeText.mock.calls[0] as unknown[])[0])).toMatch(/[?&]cam=23\.58900,46\.77000,17\.00,0,50(&|$)/);
    const said = h.querySelector('.bld-act-said')!;
    expect(said.getAttribute('role')).toBe('status');
    expect(said.textContent).toBe('Link copied');
  });
  it('the stylesheet: 44 px targets, 14 px text, the said line 12 px', () => {
    const css = readFileSync('src/ui/building-actions.css', 'utf8');
    expect(css).toMatch(/\.bld-act \{[^}]*min-height: 44px; min-width: 44px;[^}]*font: 500 14px/);
    expect(css).toMatch(/\.bld-act-said \{ font-size: 12px;/);
  });
});
