// @vitest-environment happy-dom
// The organizations part of the account panel: the switcher, the members (change a role with Apply, remove with a
// second click), invite by email, pending invitations, invitations for me (accept), the shared projects (open, save the
// view), leave, create; what a viewer does not see; errors announced; axe on each state. And SsoSignIn: hidden when
// SSO is off, a real link when on, the return's error announced.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import axe from 'axe-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import OrgPanel, { SsoSignIn } from './OrgPanel';
import { AccountsError, projectFromView } from './core';
import type { OrgDetail, OrgList, OrgsClient } from './orgs';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null; let el: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); el?.remove(); root = null; el = null; try { localStorage.clear(); } catch { /* none */ } });
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 10)); });
const render = async (node: ReturnType<typeof createElement>) => {
  el = document.createElement('main'); document.body.append(el); root = createRoot(el);
  await act(async () => { root!.render(node); }); await flush();
};
const $ = <T extends HTMLElement>(sel: string) => el!.querySelector<T>(sel)!;
const byLabel = (l: string) => el!.querySelector<HTMLElement>(`[aria-label="${l}"]`)!;
const byText = (text: string) => [...el!.querySelectorAll<HTMLElement>('button, a')].find((b) => b.textContent === text)!;
const type = (node: HTMLInputElement, v: string) => act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(node, v); node.dispatchEvent(new Event('input', { bubbles: true })); });
const pick = (node: HTMLSelectElement, v: string) => act(async () => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(node, v); node.dispatchEvent(new Event('change', { bubbles: true })); });
const click = async (n: HTMLElement) => { await act(async () => { n.click(); }); await flush(); };
const submit = async (f: HTMLFormElement) => { await act(async () => { f.requestSubmit(); }); await flush(); };
const axeOk = async () => { const r = await axe.run(el!, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } }); return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 90)).join(' | ')}`); };
const status = () => el!.querySelector('[role="status"]')!.textContent;
const alertText = () => el!.querySelector('[role="alert"]')?.textContent ?? '';

const ORG = { id: 'o1', name: 'Primaria Test', role: 'owner' as const, members: 2, createdAt: '2026-11-20T12:00:00Z', sso: false, ssoDomain: null };
function detail(role: 'owner' | 'editor' | 'viewer' = 'owner'): OrgDetail {
  return { ...ORG, role, memberList: [
    { id: 'u1', email: 'ana@example.org', role, via: 'creator', since: '2026-11-20T12:00:00Z', you: true },
    { id: 'u2', email: 'bob@example.org', role: 'editor', via: 'sso', since: '2026-11-20T12:00:00Z', you: false },
  ], invitations: role === 'owner' ? [{ id: 'i9', email: 'zed@example.org', role: 'viewer', createdAt: '2026-11-20T12:00:00Z', expiresAt: '2026-12-04T12:00:00Z' }] : [] };
}
function fake(over: Partial<OrgsClient> = {}, role: 'owner' | 'editor' | 'viewer' = 'owner', list: Partial<OrgList> = {}): OrgsClient {
  return {
    list: vi.fn(async () => ({ organizations: [{ ...ORG, role }, { ...ORG, id: 'o2', name: 'Atelier', role: 'viewer' as const }], invitations: [], canCreate: true, ...list })),
    create: vi.fn(async (name: string) => ({ ...ORG, id: 'o3', name })),
    get: vi.fn(async (id: string) => (id === 'o2' ? { ...detail('viewer'), id: 'o2', name: 'Atelier' } : detail(role))),
    rename: vi.fn(), remove: vi.fn(),
    invite: vi.fn(async (_o: string, email: string) => ({ id: 'i10', email, role: 'viewer' as const, createdAt: '', expiresAt: '', mailed: true })),
    withdraw: vi.fn(async () => undefined), accept: vi.fn(async () => ORG), decline: vi.fn(async () => undefined),
    setRole: vi.fn(async (_o: string, id: string, r: 'owner' | 'editor' | 'viewer') => ({ id, role: r })), removeMember: vi.fn(async () => undefined),
    projects: vi.fn(async () => ({ projects: [{ id: 'p1', title: 'Parks', place: 'cluj-napoca', version: 1, rev: 1, bytes: 1, createdAt: '', updatedAt: '2026-11-20T12:00:00Z', state: 'draft' as const, license: null, blockedReason: null, deletedAt: null, purgeAt: null, orgId: 'o1' }], role })),
    openProject: vi.fn(async () => projectFromView({ title: 'Parks', place: 'cluj-napoca', view: null, theme: null, modules: [] })),
    createProject: vi.fn(async () => ({ id: 'p2', title: 'New view', place: 'cluj-napoca', version: 1, rev: 1, bytes: 1, createdAt: '', updatedAt: '', state: 'draft' as const, license: null, blockedReason: null, deletedAt: null, purgeAt: null, orgId: 'o1' })),
    sso: vi.fn(async () => ({ enabled: true, label: 'x' })), ssoStart: (h?: string) => `https://acc.example.org/auth/oidc/start${h ? '?hint=x' : ''}`,
    ...over,
  } as OrgsClient;
}
const panel = (client: OrgsClient, lang: 'en' | 'ro' = 'en', onOpen = vi.fn(() => 'ok' as const)) =>
  render(createElement(OrgPanel, { client, lang, currentProject: (t: string) => projectFromView({ title: t, place: 'cluj-napoca', view: null, theme: null, modules: [] }), onOpen }));

describe('OrgPanel', () => {
  it('an owner sees the switcher, the members with role controls, the invite form and pending invitations', async () => {
    const c = fake();
    await panel(c);
    expect($<HTMLSelectElement>('select').value).toBe('o1');
    expect(el!.textContent).toContain('Your role: Owner');
    expect(el!.textContent).toContain('bob@example.org');
    expect(el!.textContent).toContain('joined through organization sign-in');
    expect(byLabel('Role of bob@example.org')).toBeTruthy();
    expect(byLabel('Role of ana@example.org')).toBeNull(); // not on oneself
    expect(el!.textContent).toContain('zed@example.org, Viewer, expires 2026-12-04');
    expect(await axeOk()).toEqual([]);
  });

  it('changes a role only with Apply, and removes with a second click', async () => {
    const c = fake();
    await panel(c);
    const apply = byLabel('Apply the role of bob@example.org') as HTMLButtonElement;
    expect(apply.disabled).toBe(true);
    await pick(byLabel('Role of bob@example.org') as HTMLSelectElement, 'viewer');
    expect(c.setRole).not.toHaveBeenCalled();
    await click(apply);
    expect(c.setRole).toHaveBeenCalledWith('o1', 'u2', 'viewer');
    expect(status()).toBe('bob@example.org is now Viewer.');
    await click(byLabel('Remove bob@example.org'));
    expect(c.removeMember).not.toHaveBeenCalled();
    await click(byLabel('Confirm: remove bob@example.org'));
    expect(c.removeMember).toHaveBeenCalledWith('o1', 'u2');
  });

  it('invites by email with a role, refuses a bad address, withdraws', async () => {
    const c = fake();
    await panel(c);
    const form = $<HTMLInputElement>('input[type="email"]').form!;
    await type($<HTMLInputElement>('input[type="email"]'), 'nope');
    await submit(form);
    expect(alertText()).toBe('Enter an email address like name@example.org.');
    await type($<HTMLInputElement>('input[type="email"]'), 'cris@example.org');
    const roleSel = [...el!.querySelectorAll<HTMLSelectElement>('select')].find((s) => s.labels?.[0]?.textContent === 'Role')!;
    await pick(roleSel, 'editor');
    await submit(form);
    expect(c.invite).toHaveBeenCalledWith('o1', 'cris@example.org', 'editor', 'en');
    expect(status()).toBe('Invitation sent to cris@example.org.');
    await click(byLabel('Withdraw the invitation of zed@example.org'));
    expect(c.withdraw).toHaveBeenCalledWith('o1', 'i9');
  });

  it('a viewer sees members and projects but no role, invite or save controls', async () => {
    const c = fake({}, 'viewer');
    await panel(c);
    expect(el!.textContent).toContain('Your role: Viewer');
    expect(byLabel('Role of bob@example.org')).toBeNull();
    expect($('input[type="email"]')).toBeNull();
    expect(el!.textContent).not.toContain('Save this view in the organization');
    expect(byLabel('Open Parks')).toBeTruthy();
    expect(await axeOk()).toEqual([]);
  });

  it('switches organization, opens and saves shared projects, announces errors', async () => {
    const onOpen = vi.fn(() => 'ok' as const);
    const c = fake({ removeMember: vi.fn(async () => { throw new AccountsError(409, 'org-last-owner', 'x'); }) }, 'editor');
    await panel(c, 'en', onOpen);
    await click(byLabel('Open Parks'));
    expect(onOpen).toHaveBeenCalled();
    expect(status()).toBe('Opened "Parks".');
    await type([...el!.querySelectorAll<HTMLInputElement>('input[type="text"]')].find((i) => i.labels?.[0]?.textContent === 'Project title')!, 'New view');
    await click(byText('Save this view in the organization'));
    expect(c.createProject).toHaveBeenCalledWith('o1', expect.objectContaining({ title: 'New view' }));
    await click(byText('Leave this organization'));
    await click(byText('Confirm: leave'));
    expect(alertText()).toBe('An organization needs at least one owner. Make someone else owner first.');
    await pick($<HTMLSelectElement>('select'), 'o2');
    expect(c.get).toHaveBeenLastCalledWith('o2');
    expect(status()).toBe('Showing Atelier.');
    expect(localStorage.getItem('od-org')).toBe('o2');
  });

  it('accepts an invitation, creates an organization, in Romanian too', async () => {
    const c = fake({}, 'owner', { organizations: [], invitations: [{ id: 'i1', email: 'ana@example.org', role: 'editor', createdAt: '', expiresAt: '', orgId: 'o1', orgName: 'Primaria Test' }] });
    await panel(c, 'ro');
    expect(el!.textContent).toContain('Nu ești într-o organizație.');
    expect(el!.textContent).toContain('Primaria Test, ca Editor');
    expect(await axeOk()).toEqual([]);
    await click(byLabel('Acceptă invitația în Primaria Test'));
    expect(c.accept).toHaveBeenCalledWith('i1');
    await type([...el!.querySelectorAll<HTMLInputElement>('input[type="text"]')].find((i) => i.labels?.[0]?.textContent === 'Numele organizației')!, 'Atelier nou');
    await click(byText('Creează'));
    expect(c.create).toHaveBeenCalledWith('Atelier nou');
  });

  it('says organizations come with a paid account when it cannot create', async () => {
    await panel(fake({}, 'owner', { canCreate: false, organizations: [] }));
    expect(el!.textContent).toContain('Organizations come with a paid account.');
    expect(byText('Create')).toBeUndefined();
  });
});

describe('SsoSignIn', () => {
  it('is hidden while SSO is off, a link when on, and announces a failed return', async () => {
    await render(createElement(SsoSignIn, { client: fake({ sso: vi.fn(async () => ({ enabled: false, label: null })) }), lang: 'en', result: null }));
    expect(el!.textContent).toBe('');
    act(() => root?.unmount()); el?.remove();
    await render(createElement(SsoSignIn, { client: fake(), lang: 'en', result: { ok: false, reason: 'not-invited' } }));
    const a = byText('Sign in with your organization') as HTMLAnchorElement;
    expect(a.getAttribute('href')).toBe('https://acc.example.org/auth/oidc/start');
    expect(alertText()).toBe('Accounts are by invitation for now, and this address has no invitation.');
    expect(await axeOk()).toEqual([]);
  });
});
