// @vitest-environment happy-dom
// The topbar's account button: "Sign in" opens the sign-in dialog while signed out, with a small menu next to it for
// "Projects in this browser"; signed in, a menu button (WAI-ARIA pattern: arrows, Home / End, Escape back to the
// button) with My projects, Projects in this browser, Your data, Sign out, Sign out on all devices. After a sign-in the
// focus comes back to the button and a banner offers to move the browser's projects. The dock gives the panel a real
// box. No request to the service before the person uses it. axe with the menu, the dialog and the panels open.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AccountMenu from './AccountMenu';
import { DOCK } from './dock';
import { clearPending } from '@orizont3d/viewer/adopt/conturi/gate';
import { projectFromView, type Account, type AccountsClient } from './core';
import { memoryStore, type LocalStore } from './local';
import { resetSession, setAccount, setSharedClient } from './session';
import { setSignInMode } from './mode';
// These tests cover the email-code sign-in (VITE_ACCOUNTS_SIGNIN=code); the default email + password sign-in is
// tested in PasswordDialog.test.tsx and SecurityPanel.test.tsx.


(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null; let el: HTMLElement | null = null;
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 10)); });
const ACCOUNT: Account = { id: 'u1', email: 'ana@example.org', role: 'free', createdAt: '2026-11-20T12:00:00Z', termsVersion: '2026-11-20', projects: 0, entitlements: { profile: 'public', projectsMax: 20, projectBytesMax: 5242880 } };
const client = () => ({
  start: vi.fn(async () => ({ sent: true, expiresInMinutes: 15 })),
  verifyCode: vi.fn(async () => ({ account: ACCOUNT, created: false })),
  me: vi.fn(async () => ACCOUNT), logout: vi.fn(async () => undefined), logoutAll: vi.fn(async () => undefined),
  listProjects: vi.fn(async () => ({ projects: [], max: 20 })), listTrash: vi.fn(async () => ({ projects: [], days: 30 })),
}) as unknown as AccountsClient & { me: ReturnType<typeof vi.fn>; logout: ReturnType<typeof vi.fn>; logoutAll: ReturnType<typeof vi.fn>; start: ReturnType<typeof vi.fn>; verifyCode: ReturnType<typeof vi.fn> };
let c: ReturnType<typeof client>;
beforeEach(() => { c = client(); setSharedClient(c); resetSession(); setSignInMode('code'); });
afterEach(() => { act(() => root?.unmount()); el?.remove(); root = null; el = null; document.body.innerHTML = ''; resetSession(); setSharedClient(null); clearPending(); setSignInMode('password'); });
const mount = async (local: LocalStore = memoryStore()) => {
  el = document.createElement('header'); document.body.append(el); root = createRoot(el);
  await act(async () => { root!.render(createElement(AccountMenu, { lang: 'en', place: 'cluj-napoca', local })); });
  await flush();
};
const type = (node: HTMLInputElement, v: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(node, v); node.dispatchEvent(new Event('input', { bubbles: true }));
});
const submit = async (form: HTMLFormElement) => { await act(async () => { form.requestSubmit(); }); await flush(); };
const button = () => el!.querySelector<HTMLButtonElement>('button')!;
const key = (n: Element, k: string) => act(async () => { n.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); await new Promise((r) => setTimeout(r, 5)); });
const axeOk = async (node: Element) => { const r = await axe.run(node, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } }); return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 90)).join(' | ')}`); };

describe('the account button in the topbar', () => {
  it('says "Sign in" while signed out, asks nothing of the service, and opens the sign-in dialog', async () => {
    await mount();
    expect(button().textContent).toBe('Sign in');
    expect(button().getAttribute('aria-haspopup')).toBe('dialog');
    expect(c.me).not.toHaveBeenCalled(); // R-AUTH-1: no request before the person's gesture
    await act(async () => { button().click(); }); await flush();
    const dialog = document.querySelector('dialog')!;
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(dialog.querySelector('h2')!.textContent).toBe('Sign in or create an account');
    expect(document.activeElement).toBe(dialog.querySelector('input[type=email]'));
    expect(button().getAttribute('aria-expanded')).toBe('true');
    expect(await axeOk(document.body)).toEqual([]);
    await act(async () => { dialog.dispatchEvent(new Event('cancel', { cancelable: true })); }); await flush();
    expect(document.querySelector('dialog')).toBeNull();
    expect(document.activeElement).toBe(button());
  });

  it('after the code: the dialog closes, the focus is back on the (now account) button, and it says so', async () => {
    await mount();
    await act(async () => { button().click(); }); await flush();
    const d = () => document.querySelector('dialog')!;
    await type(d().querySelector<HTMLInputElement>('input[type=email]')!, 'ana@example.org');
    await submit(d().querySelector('form')!);
    await type(d().querySelector<HTMLInputElement>('input[autocomplete=one-time-code]')!, '123 456');
    await submit(d().querySelector('form')!);
    expect(c.verifyCode).toHaveBeenCalledWith('ana@example.org', '123456');
    expect(document.querySelector('dialog')).toBeNull();
    expect(button().getAttribute('aria-label')).toBe('Account menu, signed in as ana@example.org');
    expect(document.activeElement).toBe(button());
    expect(el!.querySelector('[role=status]')!.textContent).toBe('Signed in as ana@example.org');
    expect(document.querySelector('section[aria-label="Projects in this browser"]')).toBeNull(); // nothing to move
  });

  it('a new account with projects in this browser: "Your account is ready." and a banner that blocks nothing', async () => {
    c.verifyCode.mockResolvedValueOnce({ needsAge: true }).mockResolvedValueOnce({ account: ACCOUNT, created: true });
    const local = memoryStore();
    await local.put(projectFromView({ title: 'Walk', place: 'cluj-napoca', view: null, theme: null, modules: [] }));
    await mount(local);
    await act(async () => { button().click(); }); await flush();
    const d = () => document.querySelector('dialog')!;
    await type(d().querySelector<HTMLInputElement>('input[type=email]')!, 'new@example.org');
    await submit(d().querySelector('form')!);
    await type(d().querySelector<HTMLInputElement>('input[autocomplete=one-time-code]')!, '123456');
    await submit(d().querySelector('form')!);
    expect(d().querySelector('h2')!.textContent).toBe('Before we create your account');
    await act(async () => { for (const b of d().querySelectorAll<HTMLInputElement>('input[type=checkbox]')) b.click(); });
    await submit(d().querySelector('form')!);
    expect(document.querySelector('dialog')).toBeNull();
    expect(document.activeElement).toBe(button());
    const banner = document.querySelector('section[aria-label="Projects in this browser"]')!;
    expect(banner.textContent).toMatch(/You have 1 project in this browser\. Move it to your account\?/);
    expect(el!.querySelector('[role=status]')!.textContent).toBe('Your account is ready. You have 1 project in this browser. Move it to your account?');
    expect(await axeOk(document.body)).toEqual([]);
    await act(async () => { [...banner.querySelectorAll('button')].find((b) => b.textContent === 'Choose')!.click(); }); await flush();
    expect(document.activeElement!.tagName).toBe('LEGEND'); // the move list, open and focused
  });

  it('signed out, the small menu holds "Projects in this browser", outside the sign-in', async () => {
    await mount();
    const more = el!.querySelector<HTMLButtonElement>('button[aria-label="More account options"]')!;
    expect(more.getAttribute('aria-haspopup')).toBe('menu');
    await key(more, 'ArrowDown');
    const items = [...el!.querySelectorAll<HTMLButtonElement>('[role=menuitem]')];
    expect(items.map((i) => i.textContent)).toEqual(['Projects in this browser']);
    expect(document.activeElement).toBe(items[0]);
    await key(items[0], 'Escape');
    expect(document.activeElement).toBe(more);
    await key(more, 'Enter');
    await act(async () => { el!.querySelector<HTMLButtonElement>('[role=menuitem]')!.click(); }); await flush();
    const panel = document.querySelector('section[aria-modal=false]')!;
    expect(panel.querySelector('h2')!.textContent).toBe('Projects in this browser');
    expect(document.activeElement).toBe(panel.querySelector('h2'));
    expect(document.querySelector('dialog')).toBeNull(); // no sign-in on the way
    expect(c.me).not.toHaveBeenCalled();
    expect(await axeOk(document.body)).toEqual([]);
  });

  it('the dock gives the panel a real box and lets the map take the clicks around it', async () => {
    act(() => setAccount(ACCOUNT));
    await mount();
    await key(button(), 'Enter');
    await act(async () => { el!.querySelectorAll<HTMLButtonElement>('[role=menuitem]')[0].click(); }); await flush();
    const inner = document.querySelector('section[aria-modal=false]')!.parentElement as HTMLElement, dock = inner.parentElement as HTMLElement;
    expect(DOCK.width).toBe('min(444px, 100vw)'); // happy-dom drops min() from the style, so the rule itself is checked
    expect(dock.getAttribute('style')).not.toMatch(/width: 0/);
    expect(dock.style.pointerEvents).toBe('none');
    expect(inner.style.pointerEvents).toBe('auto');
  });

  it('signed in, it is a menu button: arrows, Home / End, Escape back to the button', async () => {
    act(() => setAccount(ACCOUNT));
    await mount();
    const b = button();
    expect(b.getAttribute('aria-haspopup')).toBe('menu'); expect(b.getAttribute('aria-expanded')).toBe('false');
    expect(b.textContent).toBe('AAccount'); // the initial (hidden from screen readers) and the word
    expect(b.querySelector('[aria-hidden=true]')!.textContent).toBe('A');
    await key(b, 'ArrowDown');
    const menu = el!.querySelector('[role=menu]')!;
    expect(b.getAttribute('aria-expanded')).toBe('true'); expect(b.getAttribute('aria-controls')).toBe(menu.id);
    expect(menu.getAttribute('aria-labelledby')).toBe(b.id);
    const items = [...menu.querySelectorAll<HTMLButtonElement>('[role=menuitem]')];
    expect(items.map((i) => i.textContent)).toEqual(['My projects', 'Projects in this browser', 'Your data', 'Sign out', 'Sign out on all devices']);
    expect(document.activeElement).toBe(items[0]);
    expect(await axeOk(el!)).toEqual([]);
    await key(items[0], 'ArrowDown'); expect(document.activeElement).toBe(items[1]);
    await key(items[1], 'End'); expect(document.activeElement).toBe(items[4]);
    await key(items[4], 'ArrowDown'); expect(document.activeElement).toBe(items[0]);
    await key(items[0], 'ArrowUp'); expect(document.activeElement).toBe(items[4]);
    await key(items[4], 'Home'); expect(document.activeElement).toBe(items[0]);
    await key(items[0], 'Escape');
    expect(el!.querySelector('[role=menu]')).toBeNull();
    expect(document.activeElement).toBe(b);
  });

  it('"My projects" opens the panel on the projects; "Sign out" signs out and says so', async () => {
    act(() => setAccount(ACCOUNT));
    await mount();
    await key(button(), 'Enter');
    await act(async () => { el!.querySelectorAll<HTMLButtonElement>('[role=menuitem]')[0].click(); }); await flush();
    expect(document.activeElement!.textContent).toBe('Projects in this account');
    await act(async () => { document.querySelector<HTMLButtonElement>('[aria-label="Close the account panel"]')!.click(); }); await flush();
    await key(button(), 'Enter');
    await act(async () => { el!.querySelectorAll<HTMLButtonElement>('[role=menuitem]')[3].click(); }); await flush();
    expect(c.logout).toHaveBeenCalledTimes(1);
    expect(button().textContent).toBe('Sign in');
    expect(el!.querySelector('[role=status]')!.textContent).toBe('You are signed out.');
  });

  it('after a reload, a signed-in hint shows "Account" without asking the service', async () => {
    localStorage.setItem('od-account-hint', '1');
    await mount();
    expect(button().getAttribute('aria-label')).toBe('Account menu');
    expect(c.me).not.toHaveBeenCalled();
    expect(localStorage.getItem('od-account-hint')).toBe('1'); // only "1": no email, no id
  });
});

describe('one account panel at a time in the dock', () => {
  const pick = async (label: string) => {
    await key(button(), 'Enter');
    const item = [...el!.querySelectorAll<HTMLButtonElement>('[role=menuitem]')].find((i) => i.textContent === label)!;
    await act(async () => { item.click(); }); await flush();
  };
  const panels = () => [...document.querySelectorAll<HTMLElement>('section[aria-modal=false]')];
  for (const [first, second, heading] of [['Projects in this browser', 'My projects', 'Projects in this account'], ['My projects', 'Projects in this browser', 'Projects in this browser'], ['Your data', 'Projects in this browser', 'Projects in this browser'], ['Projects in this browser', 'Your data', 'Your data']] as const) {
    it(`"${first}" then "${second}": exactly one panel, the new one, focus on its heading; Escape back to Account; axe`, async () => {
      act(() => setAccount(ACCOUNT));
      await mount();
      await pick(first);
      await pick(second);
      expect(panels()).toHaveLength(1);
      expect(document.querySelectorAll('body > div')).toHaveLength(1); // one dock
      expect(document.activeElement!.textContent).toBe(heading);
      expect(panels()[0].contains(document.activeElement)).toBe(true);
      expect(await axeOk(document.body)).toEqual([]);
      await key(document.activeElement!, 'Escape');
      expect(panels()).toHaveLength(0);
      expect(document.activeElement).toBe(button());
    });
  }
});

describe('with projects in this browser, "My projects" is not covered by the browser\'s projects', () => {
  it('"Projects in this browser" then "My projects": one panel, no "Projects in this browser" region in it, focus on its projects', async () => {
    const local = memoryStore();
    await local.put(projectFromView({ title: 'Parks', place: 'cluj-napoca', view: null, theme: 'noapte', modules: [] }));
    act(() => setAccount(ACCOUNT));
    await mount(local);
    for (const label of ['Projects in this browser', 'My projects']) {
      await key(button(), 'Enter');
      await act(async () => { [...el!.querySelectorAll<HTMLButtonElement>('[role=menuitem]')].find((i) => i.textContent === label)!.click(); }); await flush();
    }
    const panels = [...document.querySelectorAll('section[aria-modal=false]')];
    expect(panels).toHaveLength(1);
    expect(panels[0].querySelector('[aria-label="Projects in this browser"]')).toBeNull();
    expect(document.activeElement!.textContent).toBe('Projects in this account');
    expect(await axeOk(document.body)).toEqual([]);
    await key(document.activeElement!, 'Escape');
    expect(document.activeElement).toBe(button());
  });
});
