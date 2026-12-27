// @vitest-environment happy-dom
// The account button in the real topbar (TopHud), on the start globe and on the map: after the code the "Sign in"
// button is replaced by the account menu (initial + "Account"), never by nothing; Sign out is one click (and the
// keyboard) away in that menu; a failed verify keeps the dialog open with the reason; the flag and a sign-in in
// progress survive a page reload that drops `f` from the link (gate.ts).
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TopHud } from '@orizont3d/viewer/ui/TopHud';
import type { AppState, Place, Theme } from '@orizont3d/viewer/core/types';
import AccountMenu from './AccountMenu';
import { AccountsError, type Account, type AccountsClient } from './core';
import { accountsOn, clearPending, readPending, savePending } from '@orizont3d/viewer/adopt/conturi/gate';
import { memoryStore } from './local';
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
}) as unknown as AccountsClient & Record<'start' | 'verifyCode' | 'me' | 'logout' | 'logoutAll', ReturnType<typeof vi.fn>>;
let c: ReturnType<typeof client>;
const clearStores = () => { try { sessionStorage.clear(); localStorage.clear(); } catch { /* none */ } };
beforeEach(() => { clearStores(); c = client(); setSharedClient(c); resetSession(); setSignInMode('code'); });
afterEach(() => { act(() => root?.unmount()); el?.remove(); root = null; el = null; document.body.innerHTML = ''; resetSession(); setSharedClient(null); clearStores(); setSignInMode('password'); });

const PLACE = { id: 'cluj-napoca', name: { en: 'Cluj-Napoca', ro: 'Cluj-Napoca' } } as unknown as Place;
const THEMES = [{ id: 'paper', name: { en: 'Paper', ro: 'Hartie' }, mode: 'light' }] as unknown as Theme[];
type Where = 'globe' | 'map';
const mountTopbar = async (where: Where, lang: 'en' | 'ro' = 'en') => {
  el = document.createElement('div');
  el.className = where === 'globe' ? 'app-shell is-home' : 'app-shell';
  document.body.append(el); root = createRoot(el);
  const state = { place: 'cluj-napoca', theme: 'paper', modules: [], projection: where === 'globe' ? 'globe' : 'mercator' } as unknown as AppState;
  await act(async () => {
    root!.render(createElement(TopHud, {
      lang, state, place: PLACE, places: [PLACE], themes: THEMES, timeLabel: '12:00', sunLabel: '', onChange: () => {},
      account: createElement(AccountMenu, { lang, place: 'cluj-napoca', local: memoryStore() }),
    }));
  });
  await flush();
};
const acc = () => el!.querySelector('.hud-actions .od-acc')!;
const accButton = () => acc().querySelector<HTMLButtonElement>('button')!;
const type = (node: HTMLInputElement, v: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(node, v); node.dispatchEvent(new Event('input', { bubbles: true }));
});
const dlg = () => document.querySelector('dialog');
const submit = async () => { await act(async () => { dlg()!.querySelector('form')!.requestSubmit(); }); await flush(); };
const toCode = async () => { await type(dlg()!.querySelector<HTMLInputElement>('input[type=email]')!, 'ana@example.org'); await submit(); };
const key = (n: Element, k: string) => act(async () => { n.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); await new Promise((r) => setTimeout(r, 5)); });
const items = () => [...el!.querySelectorAll<HTMLButtonElement>('[role=menuitem]')];

describe.each<Where>(['globe', 'map'])('the account button in the topbar on the %s', (where) => {
  it('after the code, "Sign in" becomes the account menu (initial + "Account"), not nothing', async () => {
    await mountTopbar(where);
    expect(accButton().textContent).toBe('Sign in');
    await act(async () => { accButton().click(); }); await flush();
    await toCode();
    await type(dlg()!.querySelector<HTMLInputElement>('input[autocomplete=one-time-code]')!, '123456');
    await submit();
    expect(dlg()).toBeNull();
    const b = accButton();
    expect(b.textContent).toBe('AAccount'); // the avatar "A" (aria-hidden) then "Account"
    expect(b.querySelector('[aria-hidden=true]')!.textContent).toBe('A');
    expect(b.getAttribute('aria-label')).toBe('Account menu, signed in as ana@example.org');
    expect(b.getAttribute('aria-haspopup')).toBe('menu');
    expect(document.activeElement).toBe(b);
  });

  it('signed in, the menu has My projects, Projects in this browser, Your data, Sign out, Sign out on all devices; Sign out is one click', async () => {
    setAccount(ACCOUNT);
    await mountTopbar(where);
    await act(async () => { accButton().click(); }); await flush();
    expect(items().map((i) => i.textContent)).toEqual(['My projects', 'Projects in this browser', 'Your data', 'Sign out', 'Sign out on all devices']);
    await act(async () => { items()[3].click(); }); await flush();
    expect(c.logout).toHaveBeenCalledTimes(1);
    expect(accButton().textContent).toBe('Sign in');
  });

  it('Sign out by keyboard: Enter opens the menu, End then ArrowUp reaches Sign out', async () => {
    setAccount(ACCOUNT);
    await mountTopbar(where);
    await key(accButton(), 'Enter');
    expect(document.activeElement).toBe(items()[0]);
    await key(items()[0], 'End');
    await key(items()[4], 'ArrowUp');
    expect(document.activeElement?.textContent).toBe('Sign out');
    await act(async () => { (document.activeElement as HTMLButtonElement).click(); }); await flush();
    expect(c.logout).toHaveBeenCalledTimes(1);
  });

  it('in Romanian: "Cont" with the initial, and "Deconectare" in the menu', async () => {
    setAccount(ACCOUNT);
    await mountTopbar(where, 'ro');
    expect(accButton().textContent).toBe('ACont');
    await act(async () => { accButton().click(); }); await flush();
    expect(items().map((i) => i.textContent)).toContain('Deconectare');
  });
});

describe('a failed verify keeps the dialog open with the reason', () => {
  it.each([
    ['the network (or CORS) fails', new AccountsError(0, 'network', 'network'), "We can't reach the service. Check your connection and try again."],
    ['the code is wrong', new AccountsError(400, 'code-wrong', 'no'), 'That code is not right. Check the latest email, or send a new code.'],
  ])('%s', async (_what, error, said) => {
    c.verifyCode.mockRejectedValueOnce(error);
    await mountTopbar('globe');
    await act(async () => { accButton().click(); }); await flush();
    await toCode();
    await type(dlg()!.querySelector<HTMLInputElement>('input[autocomplete=one-time-code]')!, '123456');
    await submit();
    expect(dlg()).not.toBeNull();
    expect(dlg()!.hasAttribute('open')).toBe(true);
    expect([...dlg()!.querySelectorAll('[role=alert]')].map((n) => n.textContent)).toContain(said);
    expect(accButton().textContent).toBe('Sign in'); // still there, still signed out
  });
});

describe('a page reload in the middle (the start page drops `f` from the link)', () => {
  it('the flag is kept for the tab, and a signed-in hint keeps the button too', () => {
    expect(accountsOn([])).toBe(false);
    expect(accountsOn(['conturi'])).toBe(true);
    expect(accountsOn([])).toBe(true); // the reloaded link has no `f`
    sessionStorage.clear();
    expect(accountsOn([])).toBe(false);
    localStorage.setItem('od-account-hint', '1');
    expect(accountsOn([])).toBe(true);
  });

  it('reopens "Check your email" with the address kept, and the code then signs in', async () => {
    await mountTopbar('globe');
    await act(async () => { accButton().click(); }); await flush();
    await toCode();
    expect(readPending()?.email).toBe('ana@example.org');
    act(() => root!.unmount()); el!.remove(); // the reload
    await mountTopbar('globe');
    expect(dlg()!.hasAttribute('open')).toBe(true);
    expect(dlg()!.querySelector('h2')!.textContent).toBe('Check your email');
    expect(dlg()!.textContent).toContain('ana@example.org');
    await type(dlg()!.querySelector<HTMLInputElement>('input[autocomplete=one-time-code]')!, '123456');
    await submit();
    expect(c.verifyCode).toHaveBeenCalledWith('ana@example.org', '123456');
    expect(dlg()).toBeNull();
    expect(accButton().textContent).toBe('AAccount');
    expect(readPending()).toBeNull();
  });

  it('closing the dialog forgets it; an expired code is not reopened', async () => {
    savePending('ana@example.org', 15, Date.now() - 16 * 60_000);
    expect(readPending()).toBeNull();
    savePending('ana@example.org', 15);
    await mountTopbar('map');
    await act(async () => { dlg()!.dispatchEvent(new Event('cancel', { cancelable: true })); }); await flush();
    expect(dlg()).toBeNull();
    expect(readPending()).toBeNull();
    clearPending();
  });
});
