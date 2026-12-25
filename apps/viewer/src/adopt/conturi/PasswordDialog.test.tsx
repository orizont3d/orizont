// @vitest-environment happy-dom
// The email + password sign-in, screen by screen: sign in (empty fields, a wrong password said the same way for any
// address, rate limit), create an account (11 characters, 16+, terms, Turnstile when a site key is set, "check your
// email", resend), forgot password (always the same "sent"), the reset link (new password, expired link), the
// confirmation link (signs in); the modal, the focus on every screen, errors tied to their fields; axe on every
// screen; Romanian.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import axe from 'axe-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PasswordDialog, { type PasswordDialogProps } from './PasswordDialog';
import { AccountsError, type Account, type AccountsClient } from './core';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null; let el: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); el?.remove(); root = null; el = null; });
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 10)); });
const ACCOUNT: Account = { id: 'u1', email: 'ana@example.org', role: 'free', createdAt: '2026-12-05T12:00:00Z', termsVersion: '2026-11-20', projects: 0,
  entitlements: { profile: 'public', projectsMax: 20, projectBytesMax: 5242880 }, emailConfirmed: true, hasPassword: true };

function fakeClient(over: Record<string, unknown> = {}) {
  return {
    login: vi.fn(async () => ACCOUNT),
    // Asked when the dialog opens; this answer is an older service (no mode): every screen as before
    providers: vi.fn(async () => ({ google: false })),
    signup: vi.fn(async () => ({ sent: true, expiresInHours: 24 })),
    resend: vi.fn(async () => ({ sent: true, expiresInHours: 24 })),
    forgot: vi.fn(async () => ({ sent: true, expiresInMinutes: 60 })),
    reset: vi.fn(async () => ACCOUNT),
    confirm: vi.fn(async () => ({ account: ACCOUNT, confirmed: 'account' })),
    ...over,
  } as unknown as AccountsClient & Record<'login' | 'signup' | 'resend' | 'forgot' | 'reset' | 'confirm', ReturnType<typeof vi.fn>>;
}
const mount = async (props: Partial<PasswordDialogProps> = {}) => {
  el = document.createElement('main'); document.body.append(el); root = createRoot(el);
  const all: PasswordDialogProps = { client: fakeClient(), lang: 'en', onDone: vi.fn(), onClose: vi.fn(), ...props };
  await act(async () => { root!.render(createElement(PasswordDialog, all)); });
  await flush();
  return all;
};
const dlg = () => el!.querySelector('dialog')!;
const $ = <T extends HTMLElement>(sel: string) => dlg().querySelector<T>(sel)!;
const h2 = () => $('h2').textContent;
const byText = (text: string) => [...dlg().querySelectorAll<HTMLElement>('button, a')].find((b) => b.textContent === text)!;
const type = (node: HTMLInputElement, v: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(node, v); node.dispatchEvent(new Event('input', { bubbles: true }));
});
const tick = (node: HTMLInputElement) => act(async () => { node.click(); });
const submit = async () => { await act(async () => { dlg().querySelector('form')!.requestSubmit(); }); await flush(); };
const click = async (n: HTMLElement) => { await act(async () => { n.click(); }); await flush(); };
const emailField = () => $<HTMLInputElement>('input[type=email]');
const passwordField = () => $<HTMLInputElement>('input[name=password]');
const box = (label: string) => {
  const l = [...dlg().querySelectorAll('label')].find((x) => x.textContent === label)!;
  return dlg().querySelector<HTMLInputElement>(`#${CSS.escape(l.htmlFor)}`)!;
};
const axeOk = async () => { const r = await axe.run(el!, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } }); return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 90)).join(' | ')}`); };
const fieldError = (input: HTMLInputElement) => {
  const ids = (input.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean);
  return ids.map((i) => dlg().querySelector(`#${CSS.escape(i)}`)).find((n) => n?.getAttribute('role') === 'alert')?.textContent ?? null;
};
const status = () => dlg().querySelector('[role=status]')!.textContent;

describe('sign in', () => {
  it('opens as a modal named by its title, focus in the email field, autocomplete for password managers, axe clean', async () => {
    await mount();
    expect(dlg().hasAttribute('open')).toBe(true);
    expect(dlg().getAttribute('aria-labelledby')).toBe($('h2').id);
    expect(h2()).toBe('Sign in');
    expect(document.activeElement).toBe(emailField());
    expect(emailField().autocomplete).toBe('username');
    expect(passwordField().autocomplete).toBe('current-password');
    expect(passwordField().type).toBe('password');
    expect(await axeOk()).toEqual([]);
  });

  it('says what is missing on its field and moves the focus there', async () => {
    const p = await mount();
    await submit();
    expect(fieldError(emailField())).toBe('Enter your email address');
    expect(emailField().getAttribute('aria-invalid')).toBe('true');
    await type(emailField(), 'ana@example.org');
    await submit();
    expect(fieldError(passwordField())).toBe('Enter your password');
    expect(document.activeElement).toBe(passwordField());
    expect((p.client as unknown as { login: ReturnType<typeof vi.fn> }).login).not.toHaveBeenCalled();
  });

  it('signs in and hands the account over', async () => {
    const p = await mount();
    await type(emailField(), 'ana@example.org'); await type(passwordField(), 'correct horse battery');
    await submit();
    expect(p.onDone).toHaveBeenCalledWith(ACCOUNT, false);
  });

  it('a refused password reads the same whatever the address, on the password field', async () => {
    const client = fakeClient({ login: vi.fn(async () => { throw new AccountsError(401, 'credentials', 'x'); }) });
    await mount({ client });
    await type(emailField(), 'nobody@example.org'); await type(passwordField(), 'whatever long enough');
    await submit();
    expect(fieldError(passwordField())).toBe('The email or the password is not right.');
    expect(document.activeElement).toBe(passwordField());
    expect(await axeOk()).toEqual([]);
  });

  it('the limit says when to try again', async () => {
    const client = fakeClient({ login: vi.fn(async () => { throw new AccountsError(429, 'rate-limit', 'x', 1200); }) });
    await mount({ client });
    await type(emailField(), 'ana@example.org'); await type(passwordField(), 'whatever long enough');
    await submit();
    expect(dlg().querySelector('[role=alert]')!.textContent).toBe('Too many tries. Try again in 20 minutes.');
  });

  it('"Show password" switches the field to plain text', async () => {
    await mount();
    await tick(box('Show password'));
    expect(passwordField().type).toBe('text');
  });

  it('Escape closes it', async () => {
    const p = await mount();
    await act(async () => { dlg().dispatchEvent(new Event('cancel', { cancelable: true })); });
    await act(async () => { dlg().dispatchEvent(new Event('close')); });
    expect(p.onClose).toHaveBeenCalled();
  });
});

describe('create an account', () => {
  const toSignUp = async (props: Partial<PasswordDialogProps> = {}) => { const p = await mount(props); await click(byText('New here? Create an account')); return p; };

  it('asks 11 characters, 16+ and the terms, each on its field, and creates nothing before', async () => {
    const p = await toSignUp();
    expect(h2()).toBe('Create an account');
    expect(document.activeElement).toBe(emailField());
    expect(passwordField().autocomplete).toBe('new-password');
    await type(emailField(), 'ana@example.org'); await type(passwordField(), 'short one');
    await submit();
    expect(fieldError(passwordField())).toBe('Use at least 11 characters. You entered 9.');
    await type(passwordField(), 'correct horse battery');
    await submit();
    expect(fieldError(box('I am 16 or older'))).toBe('Confirm that you are 16 or older to create an account');
    expect(document.activeElement).toBe(box('I am 16 or older'));
    await tick(box('I am 16 or older'));
    await submit();
    expect(fieldError(box('I accept the terms of use and I have read the privacy notice'))).toBe('Accept the terms of use to create an account');
    expect((p.client as unknown as { signup: ReturnType<typeof vi.fn> }).signup).not.toHaveBeenCalled();
    expect(await axeOk()).toEqual([]);
  });

  it('then "Check your email", the same words for any address, said in the live region; "Send again" works', async () => {
    const p = await toSignUp();
    await type(emailField(), 'ana@example.org'); await type(passwordField(), 'correct horse battery');
    await tick(box('I am 16 or older')); await tick(box('I accept the terms of use and I have read the privacy notice'));
    await submit();
    const c = p.client as unknown as Record<string, ReturnType<typeof vi.fn>>;
    expect(c.signup).toHaveBeenCalledWith({ email: 'ana@example.org', password: 'correct horse battery', ageConfirmed: true, termsAccepted: true, turnstile: null, lang: 'en' });
    expect(h2()).toBe('Check your email');
    expect(document.activeElement).toBe($('h2'));
    expect(status()).toContain('If ana@example.org can get a new account, we sent it a confirmation link, valid for 24 hours.');
    expect(dlg().querySelector('[role=status]')!.getAttribute('aria-live')).toBe('polite');
    await click(byText('Send the confirmation again'));
    expect(c.resend).toHaveBeenCalledWith('ana@example.org', 'en');
    expect(await axeOk()).toEqual([]);
  });

  it('with a Turnstile site key, waits for the check before sending', async () => {
    // the widget as a stand-in: no script is fetched (the real one comes from challenges.cloudflare.com)
    const render = vi.fn(() => 'w1');
    (window as unknown as { turnstile: unknown }).turnstile = { render, remove: vi.fn() };
    const p = await toSignUp({ siteKey: '1x00000000000000000000AA' });
    expect(dlg().querySelector('[role=group][aria-label="Anti-robot check"]')).not.toBeNull();
    expect(render).toHaveBeenCalledWith(expect.any(HTMLElement), expect.objectContaining({ sitekey: '1x00000000000000000000AA', language: 'en' }));
    await type(emailField(), 'ana@example.org'); await type(passwordField(), 'correct horse battery');
    await tick(box('I am 16 or older')); await tick(box('I accept the terms of use and I have read the privacy notice'));
    await submit();
    expect(dlg().querySelector('[role=alert]')!.textContent).toMatch(/anti-robot check did not pass/);
    expect((p.client as unknown as { signup: ReturnType<typeof vi.fn> }).signup).not.toHaveBeenCalled();
    // the check passes: the token goes with the sign-up
    const done = (render.mock.calls[0] as unknown as [HTMLElement, { callback: (t: string) => void }])[1].callback;
    await act(async () => { done('tok-1'); });
    await submit();
    expect((p.client as unknown as { signup: ReturnType<typeof vi.fn> }).signup).toHaveBeenCalledWith(expect.objectContaining({ turnstile: 'tok-1' }));
    delete (window as unknown as { turnstile?: unknown }).turnstile;
  });
});

describe('forgot password and the reset link', () => {
  it('always says the same "sent", focus on the title', async () => {
    const p = await mount();
    await click(byText('Forgot password?'));
    expect(h2()).toBe('Reset your password');
    await type(emailField(), 'ana@example.org');
    await submit();
    expect((p.client as unknown as { forgot: ReturnType<typeof vi.fn> }).forgot).toHaveBeenCalledWith('ana@example.org', 'en');
    expect(h2()).toBe('Check your email');
    expect(status()).toContain('If ana@example.org has an account, we sent it a reset link, valid for 60 minutes.');
    expect(await axeOk()).toEqual([]);
  });

  it('the reset link opens "Choose a new password", which signs in and says the other devices were signed out', async () => {
    const used = vi.fn();
    const p = await mount({ link: { kind: 'reset', token: 'r'.repeat(43) }, onLinkUsed: used });
    expect(used).toHaveBeenCalled();
    expect(h2()).toBe('Choose a new password');
    expect(document.activeElement).toBe(passwordField());
    expect(await axeOk()).toEqual([]);
    await type(passwordField(), 'a brand new password');
    await submit();
    expect((p.client as unknown as { reset: ReturnType<typeof vi.fn> }).reset).toHaveBeenCalledWith('r'.repeat(43), 'a brand new password', 'en');
    expect(p.onDone).toHaveBeenCalledWith(ACCOUNT, false, 'Your password was changed and you are signed in. Other devices were signed out.');
  });

  it('an expired reset link goes back to "Forgot password" and says why', async () => {
    const client = fakeClient({ reset: vi.fn(async () => { throw new AccountsError(400, 'link-expired', 'x'); }) });
    await mount({ client, link: { kind: 'reset', token: 'r'.repeat(43) } });
    await type(passwordField(), 'a brand new password');
    await submit();
    expect(h2()).toBe('Reset your password');
    expect(dlg().querySelector('[role=alert]')!.textContent).toBe('This link has expired or was already used. Ask for a new one.');
  });
});

describe('the confirmation link', () => {
  it('signs in by itself and says the address is confirmed', async () => {
    const p = await mount({ link: { kind: 'confirm', token: 'c'.repeat(43) } });
    expect((p.client as unknown as { confirm: ReturnType<typeof vi.fn> }).confirm).toHaveBeenCalledWith('c'.repeat(43), 'en');
    expect(p.onDone).toHaveBeenCalledWith(ACCOUNT, true, 'Your address is confirmed. You are signed in.');
  });
  it('an expired one lands on Sign in with the reason', async () => {
    const client = fakeClient({ confirm: vi.fn(async () => { throw new AccountsError(400, 'link-expired', 'x'); }) });
    await mount({ client, link: { kind: 'confirm', token: 'c'.repeat(43) } });
    expect(h2()).toBe('Sign in');
    expect(dlg().querySelector('[role=alert]')!.textContent).toBe('This link has expired or was already used. Ask for a new one.');
  });
});

describe('Romanian, and the targets', () => {
  it('speaks Romanian on every screen it shows', async () => {
    await mount({ lang: 'ro' });
    expect(h2()).toBe('Conectare');
    await click(byText('Ești nou? Creează un cont'));
    expect(h2()).toBe('Creează un cont');
    expect(byText('Ai deja cont? Conectează-te')).toBeTruthy();
    expect(await axeOk()).toEqual([]);
  });
  it('the buttons and links carry the 44 px class, the checkboxes the 44 px row', async () => {
    await mount();
    for (const b of dlg().querySelectorAll('button')) expect(b.className).toMatch(/od-acc-(primary|link|x|btn)/);
    for (const c of dlg().querySelectorAll('input[type=checkbox]')) expect(c.parentElement!.className).toBe('od-acc-check');
  });
});
