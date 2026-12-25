import { AccountsError, accountsBase, type Fetch, type OdProjectLike, type ProjectMeta } from './core';

export const ORG_ROLES = ['owner', 'editor', 'viewer'] as const;
export type OrgRole = (typeof ORG_ROLES)[number];
export interface Org { id: string; name: string; role: OrgRole; members: number; createdAt: string; sso: boolean; ssoDomain: string | null }
export interface OrgInvite { id: string; email: string; role: OrgRole; createdAt: string; expiresAt: string; orgId?: string; orgName?: string; mailed?: boolean }
export interface OrgMember { id: string; email: string; role: OrgRole; via: 'creator' | 'invite' | 'sso'; since: string; you: boolean }
export interface OrgDetail extends Org { memberList: OrgMember[]; invitations: OrgInvite[] }
export interface OrgList { organizations: Org[]; invitations: OrgInvite[]; canCreate: boolean }
export type OrgProject = ProjectMeta & { orgId: string | null };
export interface SsoInfo { enabled: boolean; label: string | null }

/** What a role may do (the service checks the same on every call; this only hides what would be refused). */
export const can = {
  write: (r: OrgRole) => r === 'owner' || r === 'editor',
  manage: (r: OrgRole) => r === 'owner',
};

export function createOrgsClient(base: string, fetchFn: Fetch = (i, init) => fetch(i, init)) {
  async function call<T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ data: T; res: Response }> {
    const init: RequestInit = { method, credentials: 'include', headers: { Accept: 'application/json', ...headers } };
    if (body !== undefined) { init.body = JSON.stringify(body); (init.headers as Record<string, string>)['Content-Type'] = 'application/json'; }
    let res: Response;
    try { res = await fetchFn(base + path, init); } catch { throw new AccountsError(0, 'network', 'network'); }
    if (res.status === 204) return { data: undefined as T, res };
    let data: unknown = null;
    try { data = await res.json(); } catch { /* an empty or non-JSON body */ }
    if (!res.ok) {
      const p = (data ?? {}) as { code?: string; detail?: string };
      const ra = Number(res.headers.get('Retry-After'));
      throw new AccountsError(res.status, p.code ?? 'http', p.detail ?? res.statusText, Number.isFinite(ra) && ra > 0 ? ra : null);
    }
    return { data: data as T, res };
  }
  const o = (id: string) => `orgs/${encodeURIComponent(id)}`;
  return {
    list: () => call<OrgList>('GET', 'orgs').then((r) => r.data),
    create: (name: string) => call<Org>('POST', 'orgs', { name }).then((r) => r.data),
    get: (id: string) => call<OrgDetail>('GET', o(id)).then((r) => r.data),
    rename: (id: string, name: string) => call<Org>('PUT', o(id), { name }).then((r) => r.data),
    remove: (id: string, confirm: string) => call<void>('DELETE', o(id), { confirm }).then(() => undefined),
    invite: (id: string, email: string, role: OrgRole, lang: 'en' | 'ro') => call<OrgInvite>('POST', `${o(id)}/invites`, { email, role, lang }).then((r) => r.data),
    withdraw: (id: string, inviteId: string) => call<void>('DELETE', `${o(id)}/invites/${encodeURIComponent(inviteId)}`).then(() => undefined),
    accept: (inviteId: string) => call<Org>('POST', `orgs/invites/${encodeURIComponent(inviteId)}/accept`, {}).then((r) => r.data),
    decline: (inviteId: string) => call<void>('POST', `orgs/invites/${encodeURIComponent(inviteId)}/decline`, {}).then(() => undefined),
    setRole: (id: string, userId: string, role: OrgRole) => call<{ id: string; role: OrgRole }>('PUT', `${o(id)}/members/${encodeURIComponent(userId)}`, { role }).then((r) => r.data),
    removeMember: (id: string, userId: string) => call<void>('DELETE', `${o(id)}/members/${encodeURIComponent(userId)}`).then(() => undefined),
    projects: (id: string) => call<{ projects: OrgProject[]; role: OrgRole }>('GET', `${o(id)}/projects`).then((r) => r.data),
    openProject: (id: string, pid: string) => call<OdProjectLike>('GET', `${o(id)}/projects/${encodeURIComponent(pid)}`).then((r) => r.data),
    createProject: (id: string, p: OdProjectLike) => call<OrgProject>('POST', `${o(id)}/projects`, p).then((r) => r.data),
    sso: () => call<SsoInfo>('GET', 'auth/oidc').then((r) => r.data),
    ssoStart: (hint?: string) => ssoStartUrl(base, hint),
  };
}
export type OrgsClient = ReturnType<typeof createOrgsClient>;

let shared: OrgsClient | null | undefined;
export function sharedOrgsClient(): OrgsClient | null {
  if (shared === undefined) {
    const base = (import.meta.env.VITE_ORGS as string | undefined) === '1' ? accountsBase(import.meta.env.VITE_ACCOUNTS_URL as string | undefined) : null;
    shared = base ? createOrgsClient(base) : null;
  }
  return shared;
}

/** Where "Sign in with your organization" goes: a top-level navigation to the service, which redirects to the IdP. */
export function ssoStartUrl(base: string, hint?: string): string {
  const u = new URL('auth/oidc/start', base);
  if (hint && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(hint.trim())) u.searchParams.set('hint', hint.trim());
  return u.href;
}

export const SSO_ERRORS = ['denied', 'state', 'exchange', 'token', 'email', 'not-invited', 'provider', 'off'] as const;
export type SsoError = (typeof SSO_ERRORS)[number];
export type SsoResult = { ok: true } | { ok: false; reason: SsoError | 'other' };

/** The service sends the browser back to `#od-sso=ok` or `#od-sso=error:<reason>`. */
export function ssoResult(hash: string): SsoResult | null {
  const m = /(?:^#|&)od-sso=([a-z:-]{2,40})(?:&|$)/.exec(hash);
  if (!m) return null;
  if (m[1] === 'ok') return { ok: true };
  const r = m[1].startsWith('error:') ? m[1].slice(6) : '';
  return { ok: false, reason: (SSO_ERRORS as readonly string[]).includes(r) ? (r as SsoError) : 'other' };
}
export function withoutSso(hash: string): string {
  const rest = hash.replace(/^#/, '').split('&').filter((p) => p && !p.startsWith('od-sso=')).join('&');
  return rest ? `#${rest}` : '';
}

let taken: { r: SsoResult | null } | undefined;
/** The return of the organization sign-in, read once per page and removed from the address bar (safe under StrictMode). */
export function takeSsoResult(): SsoResult | null {
  if (taken === undefined) {
    const r = typeof window === 'undefined' ? null : ssoResult(window.location.hash);
    if (r) history.replaceState(history.state, '', `${location.pathname}${location.search}${withoutSso(location.hash)}`);
    taken = { r };
  }
  return taken.r;
}

const PICK = 'od-org';
/** The organization last picked in the switcher (a per-viewer convenience; blocked storage = none). */
export const readPick = (): string | null => { try { return localStorage.getItem(PICK); } catch { return null; } };
export const writePick = (id: string | null) => { try { if (id) localStorage.setItem(PICK, id); else localStorage.removeItem(PICK); } catch { /* blocked */ } };
