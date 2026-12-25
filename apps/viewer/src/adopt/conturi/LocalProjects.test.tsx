// @vitest-environment happy-dom
// "Projects in this browser": its own side panel, for anyone; saving needs no account; the "only on this device"
// line once at the top; the browser's refusal to keep the storage said only when it refused; the download note only
// after the first save; delete asks twice; the focus on the title when it opens; axe; Romanian with diacritics. And
// the 2.4.11 rule that makes the side panels step aside from a focus they would cover.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import axe from 'axe-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LocalProjectsPanel from './LocalProjects';
import { projectFromView } from './core';
import { memoryStore, type LocalProject } from './local';
import { covers } from './yield';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null; let el: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); el?.remove(); root = null; el = null; });
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 10)); });
type P = Parameters<typeof LocalProjectsPanel>[0];
const mount = async (props: Partial<P> = {}) => {
  el = document.createElement('main'); document.body.append(el); root = createRoot(el);
  const all: P = { lang: 'en', currentProject: (t) => projectFromView({ title: t || 'Untitled map', place: 'cluj-napoca', view: null, theme: null, modules: [] }), onOpen: () => 'ok', onClose: vi.fn(), local: memoryStore(), persist: async () => true, ...props };
  await act(async () => { root!.render(createElement(LocalProjectsPanel, all)); });
  await flush();
  return all;
};
const $ = <T extends HTMLElement>(sel: string) => el!.querySelector<T>(sel)!;
const byText = (text: string) => [...el!.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === text)!;
const type = (node: HTMLInputElement, v: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(node, v); node.dispatchEvent(new Event('input', { bubbles: true }));
});
const click = async (n: HTMLElement) => { await act(async () => { n.click(); }); await flush(); };
const axeOk = async () => { const r = await axe.run(el!, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } }); return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 90)).join(' | ')}`); };
const lp = (id: string, title: string): LocalProject => ({ id, title, place: 'cluj-napoca', savedAt: `2026-11-20T1${id.length}:00:00Z`, project: projectFromView({ title, place: 'cluj-napoca', view: null, theme: null, modules: [] }) });

describe('Projects in this browser', () => {
  it('opens as a side panel that does not block the map, focus on its title, with the line once', async () => {
    await mount();
    const s = $('section');
    expect(s.getAttribute('role')).toBe('dialog'); expect(s.getAttribute('aria-modal')).toBe('false');
    expect(document.activeElement).toBe($('h2'));
    expect($('h2').textContent).toBe('Projects in this browser');
    expect(el!.textContent).toMatch(/These are saved only on this device\. Clearing your browser data can remove them\./);
    expect(el!.textContent).toMatch(/No projects in this browser yet\. Save the current view to start\./);
    expect(el!.textContent).not.toMatch(/may clear its storage/); // only when the browser refused
    expect(await axeOk()).toEqual([]);
  });

  it('saves without an account, says so, and notes the download once after the first save', async () => {
    try { localStorage.removeItem('od-local-reminder-dismissed'); } catch { /* none */ }
    const persist = vi.fn(async () => false);
    await mount({ persist });
    await type($<HTMLInputElement>('input[type=text]'), 'Walk');
    await act(async () => { $<HTMLFormElement>('form').requestSubmit(); }); await flush();
    expect($('[role=status]').textContent).toBe('Saved in this browser.');
    expect(persist).toHaveBeenCalledTimes(1);
    expect(el!.textContent).toMatch(/may clear its storage when space runs low/);
    expect($('[role=note]').textContent).toMatch(/Saved only on this device\. Download a copy to be safe\./);
    expect(el!.textContent).toMatch(/1 project/);
    expect(await axeOk()).toEqual([]);
    await click(byText('Dismiss'));
    expect(el!.querySelector('[role=note]')).toBeNull();
    expect(localStorage.getItem('od-local-reminder-dismissed')).toBe('1');
  });

  it('opens, and deletes only on the second click', async () => {
    const onOpen = vi.fn(() => 'ok' as const);
    const local = memoryStore([lp('a', 'Walk')]);
    await mount({ local, onOpen });
    await click($('button[aria-label="Open Walk"]'));
    expect(onOpen).toHaveBeenCalled();
    expect($('[role=status]').textContent).toBe('Opened "Walk".');
    await click($('button[aria-label="Delete Walk"]'));
    expect((await local.list()).length).toBe(1);
    await click($('button[aria-label="Confirm: delete Walk"]'));
    expect((await local.list()).length).toBe(0);
    expect($('[role=status]').textContent).toBe('Deleted "Walk".');
  });

  it('offers the sign-in only when asked to (accounts on, nobody signed in), and closes on Escape', async () => {
    const onSignIn = vi.fn();
    const p = await mount({ onSignIn });
    await click(byText('Sign in to keep them on other devices'));
    expect(onSignIn).toHaveBeenCalled();
    await act(async () => { $('section').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(p.onClose).toHaveBeenCalled();
  });

  it('speaks Romanian with diacritics', async () => {
    await mount({ lang: 'ro', local: memoryStore([lp('a', 'Plimbare'), lp('bb', 'Copaci')]) });
    expect($('h2').textContent).toBe('Proiecte în acest browser');
    expect(el!.textContent).toMatch(/Sunt salvate doar pe acest dispozitiv\. Ștergerea datelor din browser le poate elimina\./);
    expect(el!.textContent).toMatch(/2 proiecte/);
    expect($('button[aria-label="Descarcă Plimbare (.od.json)"]').textContent).toBe('Descarcă');
    expect(byText('Salvează vederea curentă')).toBeTruthy();
    expect(await axeOk()).toEqual([]);
  });
});

describe('WCAG 2.4.11: a side panel steps aside from a focus it covers', () => {
  it('covers() is true only for a box entirely under the panel', () => {
    const panel = { left: 600, top: 56, right: 1024, bottom: 768 };
    expect(covers(panel, { left: 980, top: 70, right: 1010, bottom: 100 })).toBe(true);
    expect(covers(panel, { left: 590, top: 70, right: 620, bottom: 100 })).toBe(false); // partly visible
    expect(covers(panel, { left: 10, top: 10, right: 40, bottom: 40 })).toBe(false);
    expect(covers(panel, { left: 700, top: 100, right: 700, bottom: 100 })).toBe(false); // no area
  });

  it('the panel yields while the focus is on something it covers, and comes back when the focus returns', async () => {
    await mount();
    const outside = document.createElement('button'); outside.textContent = 'Zoom in'; document.body.append(outside);
    const panel = $('section');
    panel.getBoundingClientRect = () => ({ left: 600, top: 56, right: 1024, bottom: 768, width: 424, height: 712, x: 600, y: 56, toJSON: () => ({}) });
    outside.getBoundingClientRect = () => ({ left: 980, top: 70, right: 1010, bottom: 100, width: 30, height: 30, x: 980, y: 70, toJSON: () => ({}) });
    await act(async () => { outside.focus(); });
    expect(panel.className).toContain('is-yielding');
    await act(async () => { $<HTMLHeadingElement>('h2').focus(); });
    expect(panel.className).not.toContain('is-yielding');
    outside.remove();
  });
});
