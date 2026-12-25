// @vitest-environment happy-dom
// "Sign in with Google" in the email + password dialog. Off: no button and no request (the flag off, or the service
// saying Google is off). On: the button after Google's branding (white, #747775 stroke, #1F1F1F text, the "G" mark
// hidden from screen readers, its text the accessible name, 44 px), on the sign-in and the create-account screens;
// pressing it goes to the service's /auth/google/start. The way back: signed in (ok / linked), a refusal said on the
// sign-in screen, a new person asked 16+ and the terms before the account exists. axe on each screen; Romanian.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import axe from 'axe-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PasswordDialog, { type PasswordDialogProps } from './PasswordDialog';
import { AccountsError, accountsBase, createClient, withoutToken, type Account, type AccountsClient } from './core';
import { googleReturn } from './google';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null; let el: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); el?.remove(); root = null; el = null; });
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 10)); });
const ACCOUNT: Account = { id: 'u1', email: 'ana@gmail.com', role: 'free', createdAt: '2026-12-05T12:00:00Z', termsVersion: '2026-12-08', projects: 0,
  entitlements: { profile: 'public', projectsMax: 20, projectBytesMax: 5242880 }, emailConfirmed: true, hasPassword: false };

function fakeClient(google = true, over: Record<string, unknown> = {}) {
  return {
    login: vi.fn(async () => ACCOUNT),
    providers: vi.fn(async () => ({ google })),
    googleStartUrl: vi.fn((lang: string) => `https://account.example/auth/google/start?lang=${lang}`),
    googleComplete: vi.fn(async (_t: string, age: boolean, terms: boolean) => (age && terms ? { account: ACCOUNT, created: true } : { needsAge: true, needsTerms: true, email: 'ana@gmail.com' })),
    me: vi.fn(async () => ACCOUNT),
    ...over,
  } as unknown as AccountsClient & Record<'providers' | 'googleStartUrl' | 'googleComplete' | 'me', ReturnType<typeof vi.fn>>;
}
const mount = async (props: Partial<PasswordDialogProps> = {}) => {
  el = document.createElement('main'); document.body.append(el); root = createRoot(el);
  const all: PasswordDialogProps = { client: fakeClient(), lang: 'en', onDone: vi.fn(), onClose: vi.fn(), ...props };
  await act(async () => { root!.render(createElement(PasswordDialog, all)); });
  await flush();
  return all;
};
const dlg = () => el!.querySelector('dialog')!;
const googleBtn = () => dlg().querySelector<HTMLButtonElement>('button.od-acc-google');
const byText = (text: string) => [...dlg().querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === text)!;
const click = async (n: HTMLElement) => { await act(async () => { n.click(); }); await flush(); };
const box = (label: string) => {
  const l = [...dlg().querySelectorAll('label')].find((x) => x.textContent === label)!;
  return dlg().querySelector<HTMLInputElement>(`#${CSS.escape(l.htmlFor)}`)!;
};
const axeOk = async () => { const r = await axe.run(el!, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } }); return r.violations.map((v) => v.id); };
const TOKEN = 'p'.repeat(43);

describe('The flag', () => {
  it('flag off: no button; the one request is the providers question, asked when the dialog opens', async () => {
    const client = fakeClient();
    await mount({ client });
    expect(googleBtn()).toBeNull();
    expect(client.providers).toHaveBeenCalledTimes(1);
  });
  it('flag on but Google off on the service: no button', async () => {
    const client = fakeClient(false);
    await mount({ client, googleButton: true });
    expect(client.providers).toHaveBeenCalledTimes(1);
    expect(googleBtn()).toBeNull();
  });
});

describe('The button', () => {
  it('after Google\'s guide, accessible, on sign in and create account; it goes to the service\'s start', async () => {
    const navigate = vi.fn();
    const client = fakeClient();
    await mount({ client, googleButton: true, navigate });
    const b = googleBtn()!;
    expect(b.textContent).toBe('Sign in with Google');
    expect(b.type).toBe('button');
    expect(b.style.background.toLowerCase()).toMatch(/#ffffff|rgb\(255, 255, 255\)/);
    expect(b.style.color.toLowerCase()).toMatch(/#1f1f1f|rgb\(31, 31, 31\)/);
    expect(b.style.border.toLowerCase()).toMatch(/#747775|rgb\(116, 119, 117\)/);
    expect(b.style.minHeight).toBe('44px');
    const svg = b.querySelector('svg')!;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.querySelectorAll('path')).toHaveLength(4);
    expect(dlg().querySelector('.od-acc-or')!.getAttribute('aria-hidden')).toBe('true');
    expect(await axeOk()).toEqual([]);
    await click(b);
    expect(navigate).toHaveBeenCalledWith('https://account.example/auth/google/start?lang=en');
    await click(byText('New here? Create an account'));
    expect(googleBtn()!.textContent).toBe('Sign up with Google');
  });
  it('Romanian: Google\'s own words', async () => {
    await mount({ googleButton: true, lang: 'ro' });
    expect(googleBtn()!.textContent).toBe('Conectați-vă cu Google');
  });
});

describe('Back from Google', () => {
  it('ok: reads the account and signs in; linked: says the account was linked', async () => {
    const used = vi.fn();
    const p = await mount({ google: { kind: 'ok' }, onGoogleUsed: used });
    expect(used).toHaveBeenCalled();
    expect(p.onDone).toHaveBeenCalledWith(ACCOUNT, false, undefined);
    act(() => root?.unmount()); el?.remove(); root = null;
    const q = await mount({ google: { kind: 'linked' } });
    expect(q.onDone).toHaveBeenCalledWith(ACCOUNT, false, expect.stringContaining('linked'));
  });
  it('a refusal is said at the top of the sign-in screen (email not verified)', async () => {
    const p = await mount({ google: { kind: 'error', reason: 'unverified' } });
    expect(dlg().querySelector('h2')!.textContent).toBe('Sign in');
    expect(dlg().querySelector('[role=alert]')!.textContent).toContain('Google has not verified this email address');
    expect(p.onDone).not.toHaveBeenCalled();
  });
  it('a new person: the address, then 16+ and the terms; nothing created without both boxes', async () => {
    const client = fakeClient();
    const p = await mount({ client, google: { kind: 'new', token: TOKEN } });
    expect(dlg().querySelector('h2')!.textContent).toBe('Finish with Google');
    expect(dlg().textContent).toContain('ana@gmail.com');
    expect(document.activeElement).toBe(box('I am 16 or older'));
    expect(await axeOk()).toEqual([]);
    await click(byText('Create account'));
    expect(dlg().querySelector('[role=alert]')!.textContent).toBeTruthy();
    expect(client.googleComplete).toHaveBeenCalledTimes(1); // only the first look-up
    await click(box('I am 16 or older'));
    await click(box('I accept the terms of use and I have read the privacy notice'));
    await click(byText('Create account'));
    expect(client.googleComplete).toHaveBeenLastCalledWith(TOKEN, true, true, 'en');
    expect(p.onDone).toHaveBeenCalledWith(ACCOUNT, true);
  });
  it('a new person whose step expired: back to sign in, with the reason', async () => {
    const client = fakeClient(true, { googleComplete: vi.fn(async () => { throw new AccountsError(400, 'link-expired', 'x'); }) });
    await mount({ client, google: { kind: 'new', token: TOKEN } });
    expect(dlg().querySelector('h2')!.textContent).toBe('Sign in');
    expect(dlg().querySelector('[role=alert]')!.textContent).toBe('This step has expired. Sign in with Google again.');
  });
});

describe('The fragment and the client', () => {
  it('reads #od-google= and #od-google-new=, and drops them from the address', () => {
    expect(googleReturn('#od-google=ok')).toEqual({ kind: 'ok' });
    expect(googleReturn('#x=1&od-google=linked')).toEqual({ kind: 'linked' });
    expect(googleReturn('#od-google=error:not-invited')).toEqual({ kind: 'error', reason: 'not-invited' });
    expect(googleReturn(`#od-google-new=${TOKEN}`)).toEqual({ kind: 'new', token: TOKEN });
    expect(googleReturn('#od-google=<script>')).toBeNull();
    expect(googleReturn('#od-confirm=abc')).toBeNull();
    expect(withoutToken(`#od-google-new=${TOKEN}&v=1`)).toBe('#v=1');
    expect(withoutToken('#od-google=error:state')).toBe('');
  });
  it('providers is false on any error; the start address; complete sends only ticked boxes', async () => {
    const calls: [string, RequestInit | undefined][] = [];
    const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const c = createClient(accountsBase('https://account.example')!, async (u, init) => { calls.push([u, init]); return u.endsWith('providers') ? new Response('{}', { status: 404 }) : ok({ needsTerms: true, email: 'a@b.co' }); });
    expect(await c.providers()).toEqual({ google: false });
    expect(c.googleStartUrl('ro')).toBe('https://account.example/auth/google/start?lang=ro');
    await c.googleComplete(TOKEN, true, false, 'en');
    expect(calls[1][0]).toBe('https://account.example/auth/google/complete');
    expect(JSON.parse(String(calls[1][1]!.body))).toEqual({ token: TOKEN, lang: 'en', ageConfirmed: true });
  });
});

describe('Google only for new accounts, until mail works', () => {
  it('the service says no email sign-up: no create-account link or screen (even when asked to start there); a new person is pointed to Google', async () => {
    await mount({ client: fakeClient(true, { providers: vi.fn(async () => ({ mode: 'google', google: true, passwordSignup: false, mail: false })) }), googleButton: true, start: 'signup' });
    expect(dlg().querySelector('h2')?.textContent).toBe('Sign in');
    expect([...dlg().querySelectorAll('button')].map((b) => b.textContent)).not.toContain('New here? Create an account');
    expect([...dlg().querySelectorAll('label')].map((l) => l.textContent)).not.toContain('I am 16 or older');
    expect(dlg().querySelector('input[autocomplete="new-password"]')).toBeNull();
    expect(googleBtn()?.textContent).toBe('Sign in with Google');
    expect(dlg().textContent).toContain('New here? Sign in with Google to create your account.');
    expect(await axeOk()).toEqual([]);
  });
  it('an older service that does not say: the create-account link stays, no Google hint', async () => {
    await mount({ googleButton: true });
    expect(byText('New here? Create an account')).toBeTruthy();
    expect(dlg().textContent).not.toContain('Sign in with Google to create');
  });
  it('an address that already has an account (link-off): told to sign in with the password for now, EN and RO', async () => {
    await mount({ google: googleReturn('#od-google=error:link-off') });
    expect(dlg().querySelector('[role="alert"]')?.textContent).toBe('This address already has a MapTheClouds account. Google cannot be added to it yet: for now, sign in with your email and password, or try Google again later.');
    act(() => root!.unmount()); el!.remove();
    await mount({ lang: 'ro', google: googleReturn('#od-google=error:link-off') });
    expect(dlg().querySelector('[role="alert"]')?.textContent).toContain('Google nu poate fi adăugat încă la el: deocamdată conectează-te cu emailul și parola');
    expect(googleBtn()).toBeNull();
  });
});

describe('no "Forgot password?" while the service sends no mail (/auth/providers mail:false)', () => {
  it('mail false: no "Forgot password?" (EN and RO); axe clean', async () => {
    await mount({ client: fakeClient(true, { providers: vi.fn(async () => ({ google: true, mail: false })) }), googleButton: true });
    expect([...dlg().querySelectorAll('button')].map((b) => b.textContent)).not.toContain('Forgot password?');
    expect(googleBtn()).not.toBeNull();
    expect(await axeOk()).toEqual([]);
    act(() => root!.unmount()); el!.remove();
    await mount({ lang: 'ro', client: fakeClient(true, { providers: vi.fn(async () => ({ google: true, mail: false })) }), googleButton: true });
    expect([...dlg().querySelectorAll('button')].map((b) => b.textContent)).not.toContain('Ai uitat parola?');
  });
  it('mail true, or an older service that does not say: "Forgot password?" stays; axe clean', async () => {
    await mount({ client: fakeClient(true, { providers: vi.fn(async () => ({ google: true, mail: true })) }), googleButton: true });
    expect(byText('Forgot password?')).toBeTruthy();
    expect(await axeOk()).toEqual([]);
    act(() => root!.unmount()); el!.remove();
    await mount({ client: fakeClient(true), googleButton: true });
    expect(byText('Forgot password?')).toBeTruthy();
  });
});

describe('ACCOUNTS_MODE, the dialog per mode (all from GET /auth/providers, asked when the dialog opens)', () => {
  const P = {
    off: { mode: 'off', google: false, passwordSignup: false, mail: false },
    google: { mode: 'google', google: true, passwordSignup: false, mail: false },
    full: { mode: 'full', google: true, passwordSignup: true, mail: true },
  } as const;
  const texts = () => [...dlg().querySelectorAll('button')].map((b) => b.textContent);
  const withMode = (m: keyof typeof P, over: Record<string, unknown> = {}) => fakeClient(m !== 'off', { providers: vi.fn(async () => P[m]), ...over });

  it('off: "Sign-in is closed for now." and nothing else to fill or press but Close; the focus on the heading; axe clean; RO', async () => {
    await mount({ client: withMode('off'), googleButton: true });
    expect(dlg().querySelector('h2')?.textContent).toBe('Sign in');
    expect(dlg().textContent).toContain('Sign-in is closed for now.');
    expect(dlg().querySelectorAll('input')).toHaveLength(0);
    expect(googleBtn()).toBeNull();
    expect(texts()).toEqual(['×']);
    expect(document.activeElement).toBe(dlg().querySelector('h2'));
    expect(dlg().getAttribute('aria-describedby')).toBe(dlg().querySelector('p')?.id);
    expect(await axeOk()).toEqual([]);
    act(() => root!.unmount()); el!.remove();
    await mount({ lang: 'ro', client: withMode('off'), googleButton: true });
    expect(dlg().textContent).toContain('Deocamdată nu te poți conecta.');
  });
  it('google: sign in with a password (older accounts) and with Google; no "Create an account", no "Forgot password?"; axe clean', async () => {
    await mount({ client: withMode('google'), googleButton: true });
    expect(dlg().querySelector('input[type="email"]')).not.toBeNull();
    expect(googleBtn()?.textContent).toBe('Sign in with Google');
    expect(texts()).not.toContain('New here? Create an account');
    expect(texts()).not.toContain('Forgot password?');
    expect(dlg().textContent).toContain('New here? Sign in with Google to create your account.');
    expect(await axeOk()).toEqual([]);
  });
  it('full: "Create an account" is back, with "Forgot password?" and Google; axe clean', async () => {
    await mount({ client: withMode('full'), googleButton: true });
    expect(byText('New here? Create an account')).toBeTruthy();
    expect(byText('Forgot password?')).toBeTruthy();
    expect(googleBtn()).not.toBeNull();
    expect(dlg().textContent).not.toContain('Sign in with Google to create');
    expect(await axeOk()).toEqual([]);
  });
  it('switched off while the dialog was open: the refusal (accounts-off) turns the dialog into the same sentence', async () => {
    const login = vi.fn(async () => { throw new AccountsError(404, 'accounts-off', 'sign-in is closed for now'); });
    await mount({ client: withMode('google', { login }), googleButton: true });
    const form = dlg().querySelector('form')!;
    const email = dlg().querySelector<HTMLInputElement>('input[type="email"]')!, pw = dlg().querySelector<HTMLInputElement>('input[type="password"]')!;
    await act(async () => {
      for (const [i, v] of [[email, 'ana@gmail.com'], [pw, 'correct horse battery staple']] as const) {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(i, v);
        i.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    await act(async () => { form.requestSubmit(); });
    await flush();
    expect(login).toHaveBeenCalled();
    expect(dlg().textContent).toContain('Sign-in is closed for now.');
    expect(dlg().querySelectorAll('input')).toHaveLength(0);
  });
});

describe('the client reads /auth/providers', () => {
  const answer = (body: unknown, status = 200) => createClient(accountsBase('https://account.example')!, async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
  it('keeps mode, passwordSignup and mail as the service says them', async () => {
    expect(await answer({ mode: 'google', google: true, passwordSignup: false, mail: false }).providers()).toEqual({ mode: 'google', google: true, passwordSignup: false, mail: false });
    expect(await answer({ mode: 'off', google: false, passwordSignup: false, mail: false }).providers()).toEqual({ mode: 'off', google: false, passwordSignup: false, mail: false });
  });
  it('an older service (no mode), an unknown mode, an error: only what is sure (google false on an error)', async () => {
    expect(await answer({ google: true, passwordSignup: true }).providers()).toEqual({ google: true, passwordSignup: true });
    expect(await answer({ mode: 'gogle', google: true }).providers()).toEqual({ google: true });
    expect(await answer({}, 500).providers()).toEqual({ google: false });
  });
});
