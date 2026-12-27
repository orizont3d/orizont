// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import axe from 'axe-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearPending } from '@orizont3d/viewer/adopt/conturi/gate';
import SignInDialog, { type SignInDialogProps } from './SignInDialog';
import { AccountsError, type Account, type AccountsClient } from './core';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null; let el: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); el?.remove(); root = null; el = null; vi.useRealTimers(); clearPending(); });
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 10)); });
const ACCOUNT: Account = { id: 'u1', email: 'ana@example.org', role: 'free', createdAt: '2026-11-20T12:00:00Z', termsVersion: '2026-11-20', projects: 0, entitlements: { profile: 'public', projectsMax: 20, projectBytesMax: 5242880 } };

function fakeClient(over: Partial<AccountsClient> = {}): AccountsClient {
  return {
    start: vi.fn(async () => ({ sent: true, expiresInMinutes: 15 })),
    verifyCode: vi.fn(async () => ({ account: ACCOUNT, created: false })),
    verifyToken: vi.fn(async () => ({ account: ACCOUNT, created: false })),
    me: vi.fn(async () => null),
    ...over,
  } as unknown as AccountsClient;
}
const mount = async (props: Partial<SignInDialogProps> = {}) => {
  el = document.createElement('main'); document.body.append(el); root = createRoot(el);
  const all: SignInDialogProps = { client: fakeClient(), lang: 'en', onDone: vi.fn(), onClose: vi.fn(), ...props };
  await act(async () => { root!.render(createElement(SignInDialog, all)); });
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
const submit = async () => { await act(async () => { dlg().querySelector('form')!.requestSubmit(); }); await flush(); };
const click = async (n: HTMLElement) => { await act(async () => { n.click(); }); await flush(); };
const emailField = () => $<HTMLInputElement>('input[type=email]');
const codeField = () => $<HTMLInputElement>('input[autocomplete=one-time-code]');
const axeOk = async () => { const r = await axe.run(el!, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } }); return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 90)).join(' | ')}`); };
const toCode = async (email = 'ana@example.org') => { await type(emailField(), email); await submit(); };
const fieldError = (input: HTMLInputElement) => {
  const ids = (input.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean);
  return ids.map((i) => dlg().querySelector(`#${CSS.escape(i)}`)).find((n) => n?.getAttribute('role') === 'alert')?.textContent ?? null;
};

describe('The email', () => {
  it('opens as a modal dialog named by its title, with the focus in the email field and one privacy line under the button', async () => {
    await mount();
    expect(dlg().hasAttribute('open')).toBe(true);
    expect(dlg().getAttribute('aria-labelledby')).toBe($('h2').id);
    expect(h2()).toBe('Sign in or create an account');
    expect(document.activeElement).toBe(emailField());
    const f = emailField();
    expect([f.type, f.getAttribute('autocomplete'), f.getAttribute('inputmode'), f.getAttribute('spellcheck'), f.getAttribute('autocapitalize')]).toEqual(['email', 'email', 'email', 'false', 'none']);
    expect(dlg().querySelector(`label[for="${f.id}"]`)!.textContent).toBe('Email address');
    expect(byText('Send code').getAttribute('type')).toBe('submit');
    // No paragraph about the open map, no age box here; one line after the button, the notice in a new tab
    expect(dlg().textContent).not.toMatch(/stays open to everyone|16 or older/);
    const privacy = byText('Privacy notice (opens in a new tab)') as HTMLAnchorElement;
    expect(privacy.target).toBe('_blank'); expect(privacy.parentElement!.textContent).toMatch(/^We keep your email address and the maps you save\./);
    expect(await axeOk()).toEqual([]);
  });

  it('says what is wrong next to the field, keeps what was typed, and asks nothing of the service', async () => {
    const client = fakeClient();
    await mount({ client });
    await submit();
    expect(fieldError(emailField())).toBe('Enter your email address');
    await type(emailField(), 'ana@');
    await submit();
    expect(fieldError(emailField())).toBe('Enter an email address in the correct format, like name@example.org');
    expect(emailField().getAttribute('aria-invalid')).toBe('true');
    expect(emailField().value).toBe('ana@');
    expect(document.activeElement).toBe(emailField());
    expect(client.start).not.toHaveBeenCalled();
    expect(await axeOk()).toEqual([]);
  });

  it('a rate limit at the email says when to try again; a network error is said at the top', async () => {
    const start = vi.fn().mockRejectedValueOnce(new AccountsError(429, 'rate-limit', 'x', 3500)).mockRejectedValueOnce(new AccountsError(0, 'network', 'network'));
    await mount({ client: fakeClient({ start }) });
    await toCode();
    expect(fieldError(emailField())).toBe('Too many codes for this address. Try again in an hour.');
    await submit();
    expect($('p[role=alert]').textContent).toBe("We can't reach the service. Check your connection and try again.");
  });

  it('sends the same request for any address and moves to with the focus in the code field', async () => {
    const client = fakeClient();
    await mount({ client });
    await toCode('  someone@example.org ');
    expect(client.start).toHaveBeenCalledWith('someone@example.org', 'en');
    expect(h2()).toBe('Check your email');
    expect(document.activeElement).toBe(codeField());
    expect($('[role=status]').textContent).toBe('Code sent to someone@example.org');
  });
});

describe('The code', () => {
  it('is one field that takes paste and autofill, described by the instruction', async () => {
    await mount();
    await toCode();
    const f = codeField();
    expect([f.type, f.getAttribute('inputmode'), f.getAttribute('autocomplete'), f.getAttribute('maxlength')]).toEqual(['text', 'numeric', 'one-time-code', null]);
    expect(dlg().querySelectorAll('input').length).toBe(1);
    const instr = dlg().querySelector(`#${CSS.escape(f.getAttribute('aria-describedby')!.split(' ')[0])}`)!;
    expect(instr.textContent).toBe('We sent a 6-digit code to ana@example.org. It works once, for 15 minutes. You can also open the link in the email.');
    expect(dlg().querySelector(`label[for="${f.id}"]`)!.textContent).toBe('6-digit code');
    expect(dlg().textContent).toMatch(/Not there\? Check your spam folder\. It can take a minute\./);
    expect(await axeOk()).toEqual([]);
  });

  it.each([['123 456'], ['123-456'], [' 12 34 56 '], ['123\u2013456']])('a pasted "%s" is read whole as 123456 (F-1)', async (pasted) => {
    const client = fakeClient();
    await mount({ client });
    await toCode();
    await type(codeField(), pasted);
    expect(codeField().value).toBe('123456');
    await submit();
    expect(client.verifyCode).toHaveBeenCalledWith('ana@example.org', '123456');
  });

  it('too few, too many and letters each have their own message, before any call', async () => {
    const client = fakeClient();
    await mount({ client });
    await toCode();
    await submit();
    expect(fieldError(codeField())).toBe('Enter the 6-digit code from the email');
    for (const [v, msg] of [['12345', 'The code has 6 digits. You entered 5.'], ['1234567', 'The code has 6 digits. You entered 7.'], ['12a456', 'The code is 6 digits, no letters.']]) {
      await type(codeField(), v);
      await submit();
      expect(fieldError(codeField())).toBe(msg);
      expect(codeField().getAttribute('aria-invalid')).toBe('true');
    }
    expect(client.verifyCode).not.toHaveBeenCalled();
  });

  it('a wrong code keeps the value, selected, and five wrong ones lock until a new code is sent', async () => {
    const verifyCode = vi.fn()
      .mockRejectedValueOnce(new AccountsError(400, 'code-wrong', 'x')).mockRejectedValueOnce(new AccountsError(400, 'code-wrong', 'x'))
      .mockRejectedValueOnce(new AccountsError(400, 'code-wrong', 'x')).mockRejectedValueOnce(new AccountsError(400, 'code-wrong', 'x'))
      .mockRejectedValueOnce(new AccountsError(400, 'code-wrong', 'x')).mockRejectedValueOnce(new AccountsError(400, 'code-locked', 'x'));
    const client = fakeClient({ verifyCode });
    await mount({ client, cooldownSeconds: 0 });
    await toCode();
    await type(codeField(), '000000');
    for (let i = 0; i < 5; i++) {
      await submit();
      expect(fieldError(codeField())).toBe('That code is not right. Check the latest email, or send a new code.');
      expect(codeField().value).toBe('000000');
      expect(document.activeElement).toBe(codeField());
      expect([codeField().selectionStart, codeField().selectionEnd]).toEqual([0, 6]);
    }
    await submit();
    expect(fieldError(codeField())).toBe('Too many wrong codes. Send a new code to try again.');
    expect(await axeOk()).toEqual([]);
    await click(byText('Send a new code'));
    expect(client.start).toHaveBeenCalledTimes(2);
    expect($('[role=status]').textContent).toBe('Code sent to ana@example.org');
    expect(document.activeElement).toBe(codeField());
  });

  it('an expired code and a verify rate limit say what to do next', async () => {
    const verifyCode = vi.fn().mockRejectedValueOnce(new AccountsError(400, 'code-expired', 'x')).mockRejectedValueOnce(new AccountsError(429, 'rate-limit', 'x', 42));
    await mount({ client: fakeClient({ verifyCode }) });
    await toCode();
    await type(codeField(), '123456');
    await submit();
    expect(fieldError(codeField())).toBe('That code has expired or was already used. Send a new code.');
    await submit();
    expect(fieldError(codeField())).toBe('Too many tries. Try again in 42 seconds.');
  });

  it('the resend is a link after a countdown rewritten every 10 s, not every second', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: false, toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const client = fakeClient();
    el = document.createElement('main'); document.body.append(el); root = createRoot(el);
    await act(async () => { root!.render(createElement(SignInDialog, { client, lang: 'en', onDone: vi.fn(), onClose: vi.fn(), cooldownSeconds: 60 })); });
    await type(emailField(), 'ana@example.org');
    await act(async () => { dlg().querySelector('form')!.requestSubmit(); await Promise.resolve(); await Promise.resolve(); });
    const wait = () => dlg().querySelector('.od-acc-wait')?.textContent ?? null;
    expect(wait()).toBe('You can ask for another code in 60 s');
    expect([...dlg().querySelectorAll('button')].some((b) => b.textContent === 'Send a new code')).toBe(false);
    await act(async () => { vi.advanceTimersByTime(9_000); });
    expect(wait()).toBe('You can ask for another code in 60 s'); // no rewrite inside the 10 s
    await act(async () => { vi.advanceTimersByTime(1_000); });
    expect(wait()).toBe('You can ask for another code in 50 s');
    expect(dlg().querySelector('.od-acc-wait')!.closest('[aria-live]')).toBeNull(); // the countdown is not announced
    for (const left of [40, 30, 20, 10]) { await act(async () => { vi.advanceTimersByTime(10_000); }); expect(wait()).toBe(`You can ask for another code in ${left} s`); }
    await act(async () => { vi.advanceTimersByTime(10_000); });
    expect(wait()).toBeNull();
    const resend = byText('Send a new code');
    expect(resend.className).toContain('od-acc-link');
    vi.useRealTimers();
    await click(resend);
    expect(client.start).toHaveBeenCalledTimes(2);
  });

  it('"Use a different email" goes back to with the address kept, the focus in it', async () => {
    await mount();
    await toCode('ana@example.org');
    await click(byText('Use a different email'));
    expect(h2()).toBe('Sign in or create an account');
    expect(emailField().value).toBe('ana@example.org');
    expect(document.activeElement).toBe(emailField());
  });
});

describe('Age, only for a new account, and done', () => {
  it('a returning account goes from the code straight to done, never seeing the age', async () => {
    const onDone = vi.fn();
    const client = fakeClient({ verifyCode: vi.fn(async () => ({ account: ACCOUNT, created: false })) });
    await mount({ client, onDone });
    await toCode();
    await type(codeField(), '123456');
    await submit();
    expect(onDone).toHaveBeenCalledWith(ACCOUNT, false);
    expect(dlg().textContent).not.toMatch(/16 or older/);
  });

  it('a new account answers needsAge: asks the age and the terms, refuses each unticked, and sends the same code with both', async () => {
    const onDone = vi.fn();
    const verifyCode = vi.fn().mockResolvedValueOnce({ needsAge: true }).mockResolvedValueOnce({ account: ACCOUNT, created: true });
    await mount({ client: fakeClient({ verifyCode }), onDone });
    await toCode();
    await type(codeField(), '123 456');
    await submit();
    expect(h2()).toBe('Before we create your account');
    const [box, terms] = [...dlg().querySelectorAll<HTMLInputElement>('input[type=checkbox]')];
    expect(document.activeElement).toBe(box);
    expect(dlg().querySelector(`label[for="${box.id}"]`)!.textContent).toBe('I am 16 or older');
    expect(dlg().textContent).toMatch(/We keep only the date you confirmed it, not your birth date\./);
    expect(await axeOk()).toEqual([]);
    await submit();
    expect(fieldError(box)).toBe('Confirm that you are 16 or older to create an account');
    expect(box.getAttribute('aria-invalid')).toBe('true');
    expect(verifyCode).toHaveBeenCalledTimes(1);
    await click(box);
    await submit();
    // Law 365/2002 art. 8 / Law 8/1996 art. 43: no account without accepting the terms
    expect(fieldError(terms)).toBe('Accept the terms of use to create an account');
    expect(document.activeElement).toBe(terms);
    expect(dlg().querySelector(`label[for="${terms.id}"]`)!.textContent).toBe('I accept the terms of use and I have read the privacy notice');
    expect(byText('Terms of use').getAttribute('href')).toBe('/terms.html');
    expect(verifyCode).toHaveBeenCalledTimes(1);
    expect(await axeOk()).toEqual([]);
    await click(terms);
    await submit();
    expect(verifyCode).toHaveBeenLastCalledWith('ana@example.org', '123456', true, true);
    expect(onDone).toHaveBeenCalledWith(ACCOUNT, true);
  });

  it('Is shown when only the terms are missing (needsTerms)', async () => {
    const verifyCode = vi.fn().mockResolvedValueOnce({ needsTerms: true });
    await mount({ client: fakeClient({ verifyCode }) });
    await toCode();
    await type(codeField(), '123456');
    await submit();
    expect(h2()).toBe('Before we create your account');
  });

  it('"I am under 16" creates nothing and offers the map without an account', async () => {
    const onClose = vi.fn();
    const verifyCode = vi.fn().mockResolvedValueOnce({ needsAge: true });
    await mount({ client: fakeClient({ verifyCode }), onClose });
    await toCode();
    await type(codeField(), '123456');
    await submit();
    await click(byText('I am under 16'));
    expect(h2()).toBe('No account needed');
    expect(dlg().textContent).toMatch(/You can keep using the map without an account\. Maps you save stay in this browser\./);
    expect(document.activeElement).toBe(byText('Back to the map'));
    expect(verifyCode).toHaveBeenCalledTimes(1);
    expect(await axeOk()).toEqual([]);
    await click(byText('Back to the map'));
    expect(onClose).toHaveBeenCalled();
  });

  it('when the code ran out on, it goes back to the code with the reason', async () => {
    const verifyCode = vi.fn().mockResolvedValueOnce({ needsAge: true }).mockRejectedValueOnce(new AccountsError(400, 'code-expired', 'x'));
    await mount({ client: fakeClient({ verifyCode }) });
    await toCode();
    await type(codeField(), '123456');
    await submit();
    for (const b of dlg().querySelectorAll<HTMLInputElement>('input[type=checkbox]')) await click(b);
    await submit();
    expect(h2()).toBe('Check your email');
    expect(fieldError(codeField())).toBe('That code has expired or was already used. Send a new code.');
  });
});

describe('the link from the email, closing, Romanian', () => {
  it('a link signs in once; a new address still gets', async () => {
    const used = vi.fn(), onDone = vi.fn();
    const verifyToken = vi.fn().mockResolvedValueOnce({ needsAge: true }).mockResolvedValueOnce({ account: ACCOUNT, created: true });
    await mount({ client: fakeClient({ verifyToken }), linkToken: 't'.repeat(43), onLinkTokenUsed: used, onDone });
    expect(used).toHaveBeenCalledTimes(1);
    expect(h2()).toBe('Before we create your account');
    for (const b of dlg().querySelectorAll<HTMLInputElement>('input[type=checkbox]')) await click(b);
    await submit();
    expect(verifyToken).toHaveBeenLastCalledWith('t'.repeat(43), true, true);
    expect(onDone).toHaveBeenCalledWith(ACCOUNT, true);
  });

  it('an expired link says why and starts at', async () => {
    await mount({ client: fakeClient({ verifyToken: vi.fn(async () => { throw new AccountsError(400, 'code-expired', 'x'); }) }), linkToken: 't'.repeat(43) });
    expect(h2()).toBe('Sign in or create an account');
    expect($('p[role=alert]').textContent).toBe('This sign-in link has expired or was already used. Send a new code.');
    expect(document.activeElement).toBe(emailField());
  });

  it('Escape (the dialog\'s cancel) and the close button close it', async () => {
    const a = await mount();
    await act(async () => { dlg().dispatchEvent(new Event('cancel', { cancelable: true })); });
    expect(a.onClose).toHaveBeenCalledTimes(1);
    act(() => root!.unmount()); el!.remove();
    const b = await mount();
    await click($('button[aria-label="Close sign-in"]'));
    expect(b.onClose).toHaveBeenCalledTimes(1);
  });

  it('every target is a real control with the 44 px classes', async () => {
    await mount();
    await toCode();
    for (const b of dlg().querySelectorAll('button')) expect(b.className).toMatch(/od-acc-(primary|link|x|btn)/);
  });

  it('speaks Romanian with diacritics, on every screen', async () => {
    const verifyCode = vi.fn().mockRejectedValueOnce(new AccountsError(400, 'code-wrong', 'x')).mockResolvedValueOnce({ needsAge: true });
    await mount({ lang: 'ro', client: fakeClient({ verifyCode }) });
    expect(h2()).toBe('Conectează-te sau creează un cont');
    expect(dlg().textContent).toMatch(/Îți trimitem un cod de 6 cifre pe email\./);
    expect(byText('Trimite codul')).toBeTruthy();
    expect(byText('Nota de confidențialitate (se deschide într-un tab nou)')).toBeTruthy();
    await toCode();
    expect(h2()).toBe('Verifică emailul');
    expect(dlg().textContent).toMatch(/Am trimis un cod de 6 cifre la ana@example\.org\. Funcționează o singură dată, 15 minute\./);
    await type(codeField(), '000 000');
    await submit();
    expect(fieldError(codeField())).toBe('Codul nu este corect. Verifică ultimul email sau trimite un cod nou.');
    await submit();
    expect(h2()).toBe('Înainte să creăm contul');
    expect(dlg().textContent).toMatch(/Am cel puțin 16 ani/);
    expect(dlg().textContent).toMatch(/Accept termenii de utilizare și am citit nota de confidențialitate/);
    expect(byText('Creează contul')).toBeTruthy();
    expect(await axeOk()).toEqual([]);
  });
});
