// @vitest-environment happy-dom
// "Sign-in and security" in My account: the unconfirmed address with "Send again", change password (current one checked,
// 11 characters), change email (password, not the same address, the link on the new address); errors on their fields,
// statuses in a polite live region; axe; Romanian.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import axe from 'axe-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SecurityPanel from './SecurityPanel';
import { AccountsError, type Account, type AccountsClient } from './core';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null; let el: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); el?.remove(); root = null; el = null; });
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 10)); });
const ACCOUNT: Account = { id: 'u1', email: 'ana@example.org', role: 'free', createdAt: '2026-12-05T12:00:00Z', termsVersion: '2026-11-20', projects: 0,
  entitlements: { profile: 'public', projectsMax: 20, projectBytesMax: 5242880 }, emailConfirmed: true, hasPassword: true };
const fake = (over: Record<string, unknown> = {}) => ({
  changePassword: vi.fn(async () => ACCOUNT), changeEmail: vi.fn(async () => ({ sent: true, expiresInHours: 24 })), resend: vi.fn(async () => ({ sent: true, expiresInHours: 24 })), ...over,
}) as unknown as AccountsClient & Record<'changePassword' | 'changeEmail' | 'resend', ReturnType<typeof vi.fn>>;
const mount = async (client = fake(), account: Account = ACCOUNT, lang: 'en' | 'ro' = 'en') => {
  const onAccount = vi.fn();
  el = document.createElement('main'); document.body.append(el); root = createRoot(el);
  await act(async () => { root!.render(createElement(SecurityPanel, { client, lang, account, onAccount })); });
  await flush();
  return { client, onAccount };
};
const field = (label: string) => {
  const l = [...el!.querySelectorAll('label')].find((x) => x.textContent === label)!;
  return el!.querySelector<HTMLInputElement>(`#${CSS.escape(l.htmlFor)}`)!;
};
const type = (node: HTMLInputElement, v: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(node, v); node.dispatchEvent(new Event('input', { bubbles: true }));
});
const open = async (summary: string) => { const s = [...el!.querySelectorAll('summary')].find((x) => x.textContent === summary)!; await act(async () => { (s.parentElement as HTMLDetailsElement).open = true; }); };
const submitOf = async (input: HTMLInputElement) => { await act(async () => { input.form!.requestSubmit(); }); await flush(); };
const errorOf = (input: HTMLInputElement) => {
  const ids = (input.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean);
  return ids.map((i) => el!.querySelector(`#${CSS.escape(i)}`)).find((n) => n?.getAttribute('role') === 'alert')?.textContent ?? null;
};
const axeOk = async () => (await axe.run(el!, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } })).violations.map((v) => v.id);
const status = () => el!.querySelector('[role=status]')!.textContent;

describe('sign-in and security', () => {
  it('a heading, two folded forms, labelled fields, axe clean', async () => {
    await mount();
    expect(el!.querySelector('h3')!.textContent).toBe('Sign-in and security');
    await open('Change password'); await open('Change email address');
    expect(field('Current password').autocomplete).toBe('current-password');
    expect(field('New password').autocomplete).toBe('new-password');
    expect(await axeOk()).toEqual([]);
  });

  it('changes the password: 11 characters first, then the current one checked by the service', async () => {
    const { client, onAccount } = await mount(fake({ changePassword: vi.fn(async () => { throw new AccountsError(400, 'current-wrong', 'x'); }) }));
    await open('Change password');
    await type(field('Current password'), 'old password here'); await type(field('New password'), 'too short');
    await submitOf(field('New password'));
    expect(errorOf(field('New password'))).toBe('Use at least 11 characters. You entered 9.');
    expect(client.changePassword).not.toHaveBeenCalled();
    await type(field('New password'), 'a brand new password');
    await submitOf(field('New password'));
    expect(errorOf(field('Current password'))).toBe('The current password is not right.');
    expect(document.activeElement).toBe(field('Current password'));
    expect(onAccount).not.toHaveBeenCalled();
  });

  it('says the password changed and the other devices were signed out', async () => {
    const { client, onAccount } = await mount();
    await open('Change password');
    await type(field('Current password'), 'old password here'); await type(field('New password'), 'a brand new password');
    await submitOf(field('New password'));
    expect(client.changePassword).toHaveBeenCalledWith('old password here', 'a brand new password', 'en');
    expect(onAccount).toHaveBeenCalledWith(ACCOUNT);
    expect(status()).toBe('Password changed. Other devices were signed out, and we emailed you a notice.');
    expect(el!.querySelector('[role=status]')!.getAttribute('aria-live')).toBe('polite');
  });

  it('changes the email by a link on the new address; the same address is refused here', async () => {
    const { client } = await mount();
    await open('Change email address');
    await type(field('New email address'), 'ANA@example.org'); await type(field('Password'), 'correct horse battery');
    await submitOf(field('Password'));
    expect(errorOf(field('New email address'))).toBe('That is already the address of this account.');
    await type(field('New email address'), 'ana@new.example.org');
    await submitOf(field('Password'));
    expect(client.changeEmail).toHaveBeenCalledWith('ana@new.example.org', 'correct horse battery', 'en');
    expect(status()).toBe('We sent a link to ana@new.example.org, valid for 24 hours. The address changes when you open it.');
  });

  it('an unconfirmed account sees why it cannot save, and can ask for the link again', async () => {
    const { client } = await mount(fake(), { ...ACCOUNT, emailConfirmed: false });
    expect(el!.textContent).toContain('Confirm ana@example.org to save maps');
    const b = [...el!.querySelectorAll('button')].find((x) => x.textContent === 'Send the confirmation again')!;
    await act(async () => { b.click(); }); await flush();
    expect(client.resend).toHaveBeenCalledWith('ana@example.org', 'en');
    expect(status()).toBe('Sent again. Use the newest email.');
    expect(await axeOk()).toEqual([]);
  });

  it('in Romanian', async () => {
    await mount(fake(), ACCOUNT, 'ro');
    expect(el!.querySelector('h3')!.textContent).toBe('Conectare și securitate');
    expect([...el!.querySelectorAll('summary')].map((s) => s.textContent)).toEqual(['Schimbă parola', 'Schimbă adresa de email']);
  });
});

describe('what the panel offers depends on how the person signs in, and on mail', () => {
  const summaries = () => [...el!.querySelectorAll('summary')].map((s) => s.textContent);
  it('a password account with mail on: both forms, no Google line; axe clean', async () => {
    await mount(fake(), { ...ACCOUNT, hasPassword: true, google: false, mail: true });
    expect(summaries()).toEqual(['Change password', 'Change email address']);
    expect(el!.textContent).not.toContain('You sign in with Google.');
    expect(await axeOk()).toEqual([]);
  });
  it('a Google-only account (no password, mail off): no form at all, "You sign in with Google." instead; axe clean; Romanian', async () => {
    const g = { ...ACCOUNT, email: 'ana@gmail.com', hasPassword: false, google: true, mail: false };
    await mount(fake(), g);
    expect(summaries()).toEqual([]);
    expect(el!.querySelector('input')).toBeNull();
    expect(el!.querySelector('h3')!.textContent).toBe('Sign-in and security');
    expect(el!.textContent).toContain('You sign in with Google.');
    expect(await axeOk()).toEqual([]);
    act(() => root!.unmount()); el!.remove();
    await mount(fake(), g, 'ro');
    expect(el!.textContent).toContain('Te conectezi cu Google.');
    expect(summaries()).toEqual([]);
    expect(await axeOk()).toEqual([]);
  });
  it('a Google-only account even with mail on: no "Change password", no "Change email address" (it needs the password)', async () => {
    await mount(fake(), { ...ACCOUNT, hasPassword: false, google: true, mail: true });
    expect(summaries()).toEqual([]);
  });
  it('a password account while mail is off: "Change password" stays, "Change email address" is hidden', async () => {
    await mount(fake(), { ...ACCOUNT, hasPassword: true, google: false, mail: false });
    expect(summaries()).toEqual(['Change password']);
  });
});
