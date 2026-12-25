// The session lives in an HttpOnly cookie the page cannot read; every call sends credentials and a JSON body. The
// public map never calls this: only the `conturi` tool does, and only when VITE_ACCOUNTS_URL is set at build.

import { PROJECT_VERSION } from '@orizont3d/core/project/model';
import { validateProject } from '@orizont3d/core/project/validate';
import { migrateProject, PROJECT_MIGRATIONS } from '@orizont3d/core/project-storage/migrate';
import type { Migration } from '@orizont3d/core/project-storage/types';

export type Role = 'free' | 'paid' | 'admin';
/** GET /auth/providers: the service's ACCOUNTS_MODE and what follows from it. */
export interface Providers { google: boolean; mode?: 'off' | 'google' | 'full'; passwordSignup?: boolean; mail?: boolean }

export interface Account {
  id: string; email: string; role: Role; createdAt: string; termsVersion: string; projects: number;
  entitlements: { profile: 'public' | 'commercial'; projectsMax: number; projectBytesMax: number;
    /** false: the service refuses the state `public`; draft and link work. */
    publicEnabled?: boolean };
  /** C-20: when "I am 16 or older" was confirmed (no birth date is kept). */
  ageConsentAt?: string | null;
  /** C-17: a paid account's end date; 60 days later (readOnlyFrom) it only reads. */
  paidUntil?: string | null; readOnly?: boolean; readOnlyFrom?: string | null;
  /** Email + password: false until the link in the confirmation mail is opened; the account saves nothing until then.
 */
  emailConfirmed?: boolean;
  /** An account made by the email code has no password until "Forgot password" sets one. */
  hasPassword?: boolean;
  /** A Google sign-in is linked to the account. */
  google?: boolean;
  /** False while the service sends no mail (email sign-up and codes both off): what works only by mail is hidden. */
  mail?: boolean;
}
/** Draft, link (anyone with the link, not indexed), public, blocked (by the moderators), deleted (the trash). */
export type ProjectState = 'draft' | 'link' | 'public' | 'blocked' | 'deleted';
export const AUTHOR_STATES = ['draft', 'link', 'public'] as const;
export type AuthorState = (typeof AUTHOR_STATES)[number];
/** C-19: the licenses a published project may carry (SPDX ids); CC-BY-4.0 is suggested. */
export const LICENSES = ['CC-BY-4.0', 'CC-BY-SA-4.0', 'CC-BY-NC-4.0', 'CC0-1.0', 'all-rights-reserved'] as const;
export type License = (typeof LICENSES)[number];
export const DEFAULT_LICENSE: License = 'CC-BY-4.0';
export interface ProjectMeta {
  id: string; title: string; place: string; version: number; rev: number; bytes: number; createdAt: string; updatedAt: string;
  state?: ProjectState; license?: License | null; blockedReason?: string | null; deletedAt?: string | null; purgeAt?: string | null;
}
export interface DeletionPreview { projects: number; published: { id: string; title: string; state: 'link' | 'public' }[] }
export interface ProjectView { center: [number, number]; zoom: number; bearing: number; pitch: number }
/** The fields of an.od.json project this tool reads and writes. */
export interface OdProjectLike { format: 'od-project'; version: number; title: string; place: string; view?: ProjectView | null; theme?: { id: string | null; overrides: Record<string, unknown> }; modules?: string[]; savedAt?: string | null; [k: string]: unknown }

/** A refusal of the service, with its stable code (RFC 9457 `code`) and the HTTP status. */
export class AccountsError extends Error {
  status: number; code: string; retryAfter: number | null;
  constructor(status: number, code: string, message: string, retryAfter: number | null = null) {
    super(message); this.status = status; this.code = code; this.retryAfter = retryAfter;
  }
}

export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;
/** What /auth/verify answers: signed in, or a new address that still has to confirm "16 or older". */
export type VerifyResult = { account: Account; created: boolean; needsAge?: undefined; needsTerms?: undefined }
  | { needsAge?: true; needsTerms?: true; account?: undefined; created?: undefined };

export function accountsBase(raw: string | undefined): string | null {
  if (!raw) return null;
  try { const u = new URL(raw); return u.href.endsWith('/') ? u.href : `${u.href}/`; } catch { return null; }
}

const boxes = (ageConfirmed: boolean, termsAccepted: boolean) => ({ ...(ageConfirmed ? { ageConfirmed } : {}), ...(termsAccepted ? { termsAccepted } : {}) });

export function createClient(base: string, fetchFn: Fetch = (i, init) => fetch(i, init)) {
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
  return {
    /** ageConfirmed = the "I am 16 or older" box (C-20); the sign-in dialog asks it after the code instead. */
    start: (email: string, lang: 'en' | 'ro', ageConfirmed = false) => call<{ sent: boolean; expiresInMinutes: number }>('POST', 'auth/start', { email, lang, ageConfirmed }).then((r) => r.data),
    /** A new address without the age confirmation or the terms acceptance answers { needsAge?, needsTerms? } and nothing
     *  is created; the same call with both creates the account (the service enforces it; Law 365/2002 art. 8). */
    verifyCode: (email: string, code: string, ageConfirmed = false, termsAccepted = false) => call<VerifyResult>('POST', 'auth/verify', { email, code, ...boxes(ageConfirmed, termsAccepted) }).then((r) => r.data),
    verifyToken: (token: string, ageConfirmed = false, termsAccepted = false) => call<VerifyResult>('POST', 'auth/verify', { token, ...boxes(ageConfirmed, termsAccepted) }).then((r) => r.data),
    /** Always { sent: true } for a new and an existing address alike; the mail says the rest. */
    signup: (o: { email: string; password: string; ageConfirmed: boolean; termsAccepted: boolean; turnstile: string | null; lang: 'en' | 'ro' }) =>
      call<{ sent: boolean; expiresInHours: number }>('POST', 'auth/signup', { ...o, turnstile: o.turnstile ?? undefined }).then((r) => r.data),
    /** Opens a link from a mail (#od-confirm= or #od-email=): signed in after. */
    confirm: (token: string, lang: 'en' | 'ro') => call<{ account: Account; confirmed: 'account' | 'email' }>('POST', 'auth/confirm', { token, lang }).then((r) => r.data),
    resend: (email: string, lang: 'en' | 'ro') => call<{ sent: boolean; expiresInHours: number }>('POST', 'auth/resend', { email, lang }).then((r) => r.data),
    login: (email: string, password: string) => call<{ account: Account }>('POST', 'auth/login', { email, password }).then((r) => r.data.account),
    forgot: (email: string, lang: 'en' | 'ro') => call<{ sent: boolean; expiresInMinutes: number }>('POST', 'auth/forgot', { email, lang }).then((r) => r.data),
    /** The new password from a reset link (#od-reset=): every session ends, this one signs in. */
    reset: (token: string, password: string, lang: 'en' | 'ro') => call<{ account: Account }>('POST', 'auth/reset', { token, password, lang }).then((r) => r.data.account),
    changePassword: (current: string, password: string, lang: 'en' | 'ro') => call<{ account: Account }>('POST', 'account/password', { current, password, lang }).then((r) => r.data.account),
    // ---- "Sign in with Google" ----
    /** What the service offers: google false on any error, so the button never shows broken; `mode`, `passwordSignup`
     *  and `mail` only when the service says them (an older service: unknown, the dialog keeps what it did before). */
    providers: async (): Promise<Providers> => {
      try {
        const d = (await call<{ mode?: unknown; google?: boolean; passwordSignup?: unknown; mail?: unknown }>('GET', 'auth/providers')).data;
        return { google: d?.google === true,
          ...(d?.mode === 'off' || d?.mode === 'google' || d?.mode === 'full' ? { mode: d.mode } : {}),
          ...(typeof d?.passwordSignup === 'boolean' ? { passwordSignup: d.passwordSignup } : {}),
          ...(typeof d?.mail === 'boolean' ? { mail: d.mail } : {}) };
      } catch { return { google: false }; }
    },
    /** The address the browser goes to (a top-level navigation: Google's screen cannot be called with fetch). */
    googleStartUrl: (lang: 'en' | 'ro') => `${base}auth/google/start?lang=${lang}`,
    /** A new person back from Google (#od-google-new=): without both boxes it answers which are missing and the address. */
    googleComplete: (token: string, ageConfirmed: boolean, termsAccepted: boolean, lang: 'en' | 'ro') =>
      call<{ account?: Account; created?: boolean; needsAge?: true; needsTerms?: true; email?: string }>('POST', 'auth/google/complete', { token, lang, ...boxes(ageConfirmed, termsAccepted) }).then((r) => r.data),
    changeEmail: (email: string, password: string, lang: 'en' | 'ro') => call<{ sent: boolean; expiresInHours: number }>('POST', 'account/email', { email, password, lang }).then((r) => r.data),
    /** The account, or null when not signed in (401 is the normal answer then, not an error). */
    me: async (): Promise<Account | null> => {
      try { return (await call<Account>('GET', 'auth/me')).data; } catch (e) { if (e instanceof AccountsError && e.status === 401) return null; throw e; }
    },
    logout: () => call<void>('POST', 'auth/logout', {}).then(() => undefined),
    logoutAll: () => call<void>('POST', 'auth/logout-all', {}).then(() => undefined),
    exportAccount: () => call<unknown>('GET', 'account/export').then((r) => r.data),
    /** C-16: what a deletion takes away, the published pages by name, shown before the confirmation. */
    deletionPreview: () => call<DeletionPreview>('GET', 'account/deletion-preview').then((r) => r.data),
    deleteAccount: (confirm: string, lang: 'en' | 'ro' = 'en') => call<void>('DELETE', 'account', { confirm, lang }).then(() => undefined),
    listProjects: () => call<{ projects: ProjectMeta[]; max: number }>('GET', 'projects').then((r) => r.data),
    openProject: (id: string) => call<OdProjectLike>('GET', `projects/${encodeURIComponent(id)}`).then((r) => ({ project: r.data, etag: r.res.headers.get('ETag') })),
    createProject: (p: OdProjectLike) => call<ProjectMeta>('POST', 'projects', p).then((r) => r.data),
    saveProject: (id: string, p: OdProjectLike, rev: number | null) =>
      call<ProjectMeta>('PUT', `projects/${encodeURIComponent(id)}`, p, rev === null ? {} : { 'If-Match': `"${rev}"` }).then((r) => r.data),
    /** To the trash (30 days); on a project already in the trash, or blocked, deletes it for good. */
    deleteProject: (id: string) => call<void>('DELETE', `projects/${encodeURIComponent(id)}`).then(() => undefined),
    listTrash: () => call<{ projects: ProjectMeta[]; days: number }>('GET', 'projects/trash').then((r) => r.data),
    restoreProject: (id: string) => call<ProjectMeta>('POST', `projects/${encodeURIComponent(id)}/restore`, {}).then((r) => r.data),
    setState: (id: string, state: AuthorState, license?: License | null) =>
      call<ProjectMeta>('POST', `projects/${encodeURIComponent(id)}/state`, license ? { state, license } : { state }).then((r) => r.data),
  };
}
export type AccountsClient = ReturnType<typeof createClient>;

/** The sign-in link's token, from `#od-signin=<token>` (a fragment: never sent to a server, never in a log). */
export function signinToken(hash: string): string | null {
  const m = /(?:^#|&)od-signin=([A-Za-z0-9_-]{20,128})(?:&|$)/.exec(hash);
  return m ? m[1] : null;
}
/** A link from a mail of the password sign-in: confirm the address, reset the password, confirm a new address. */
export type EmailLink = { kind: 'confirm' | 'reset' | 'email'; token: string };
export function emailLink(hash: string): EmailLink | null {
  const m = /(?:^#|&)od-(confirm|reset|email)=([A-Za-z0-9_-]{20,128})(?:&|$)/.exec(hash);
  return m ? { kind: m[1] as EmailLink['kind'], token: m[2] } : null;
}
/** At least 11 characters, no composition rules; counted as characters (the service counts the same way). */
export const PASSWORD_MIN = 11;
export const passwordLength = (p: string) => [...p.normalize('NFC')].length;

/** The hash without the token, so a reload or a copied link does not carry it. */
export function withoutToken(hash: string): string {
  const rest = hash.replace(/^#/, '').split('&').filter((p) => p && !/^od-(signin|confirm|reset|email|google|google-new)=/.test(p)).join('&');
  return rest ? `#${rest}` : '';
}

const PLACE = /^[a-z0-9][a-z0-9-]{0,63}$/;
export function projectFromView(o: { title: string; place: string; view: ProjectView | null; theme: string | null; modules: readonly string[]; now?: Date }): OdProjectLike {
  return {
    format: 'od-project', version: 1, title: o.title.trim().slice(0, 200) || 'Untitled map', place: o.place,
    savedAt: (o.now ?? new Date()).toISOString(), view: o.view, theme: { id: o.theme, overrides: {} }, modules: [...o.modules],
    layers: [], groups: [], annotations: [], steps: [],
  };
}

export function parseProjectFile(text: string, list: Migration[] = PROJECT_MIGRATIONS, current: number = PROJECT_VERSION): { ok: true; project: OdProjectLike } | { ok: false; reason: 'json' | 'format' | 'version' | 'title' | 'place'; message?: string } {
  let doc: unknown;
  try { doc = JSON.parse(text); } catch { return { ok: false, reason: 'json' }; }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc) || (doc as { format?: unknown }).format !== 'od-project') return { ok: false, reason: 'format' };
  const raw = doc as Record<string, unknown>;
  if (typeof raw.version !== 'number' || !Number.isInteger(raw.version) || raw.version < 1) return { ok: false, reason: 'version' };
  const m = migrateProject(raw, list, current);
  if (!m.ok) {
    const checked = validateProject(raw);
    const message = (!checked.ok && checked.issues.find((i) => i.path === 'version')?.message) || m.issues[0];
    return { ok: false, reason: 'version', message };
  }
  const d = m.doc as Record<string, unknown>;
  if (typeof d.title !== 'string' || !d.title.trim() || d.title.length > 200) return { ok: false, reason: 'title' };
  if (typeof d.place !== 'string' || !PLACE.test(d.place)) return { ok: false, reason: 'place' };
  return { ok: true, project: d as unknown as OdProjectLike };
}

export const isEmail = (s: string) => /^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$/.test(s.trim()) && s.trim().length <= 254;
export const isCode = (s: string) => /^\d{6}$/.test(s.trim());
/** The code as typed or pasted, with the spaces and dashes taken out first ("123 456", "123-456", " 123456 "), so a
 *  pasted code is never cut short by a length limit (F-1). Letters stay, so the check can say what is wrong. */
export const normalizeCode = (raw: string) => raw.replace(/[\s\-\u2010-\u2015\u2212.]/g, '').slice(0, 32);
/** Why a normalized code cannot be sent, or null when it is six digits. */
export function codeProblem(code: string): null | { kind: 'empty' } | { kind: 'letters' } | { kind: 'length'; n: number } {
  if (!code) return { kind: 'empty' };
  if (/\D/.test(code)) return { kind: 'letters' };
  return code.length === 6 ? null : { kind: 'length', n: code.length };
}
export const fileName = (title: string) => `${title.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64) || 'map'}.od.json`;

// ---- the shared page (`?shared=<id>`, read-only; `GET /p/{id}` on the service) ----

/** What `GET /p/{id}` answers for a page in state link or public. */
export interface SharedProject { id: string; title: string; place: string; state: 'link' | 'public'; license: License | null; updatedAt: string; document: OdProjectLike }
export type SharedResult =
  | { kind: 'ok'; page: SharedProject }
  | { kind: 'blocked' }
  | { kind: 'missing' }
  | { kind: 'error'; reason: 'network' | 'off' | 'other' };

/** A project id as the service makes them (22 URL-safe characters; a little room either way). */
export const isSharedId = (s: string | null | undefined): s is string => !!s && /^[A-Za-z0-9_-]{16,64}$/.test(s);

/** The address of a shared page in this app: the app's own address with `?shared=<id>` (the `p=` of the link is the
 *  photo mode, so the shared page has its own word). */
export function sharedUrl(id: string, appBase: string): string {
  const base = appBase.split('#')[0].split('?')[0];
  return `${base}?shared=${encodeURIComponent(id)}`;
}

/** Reads a shared page without credentials (no cookie is needed or sent): 200 = the page, 410 = blocked by the
 *  moderators (nothing of it is sent), 404 = draft, trash or missing; anything else is an error. */
export async function fetchShared(base: string | null, id: string, fetchFn: Fetch = (i, init) => fetch(i, init)): Promise<SharedResult> {
  if (!base) return { kind: 'error', reason: 'off' };
  if (!isSharedId(id)) return { kind: 'missing' };
  let res: Response;
  try { res = await fetchFn(`${base}p/${encodeURIComponent(id)}`, { method: 'GET', credentials: 'omit', headers: { Accept: 'application/json' } }); } catch { return { kind: 'error', reason: 'network' }; }
  if (res.status === 410) return { kind: 'blocked' };
  if (res.status === 404) return { kind: 'missing' };
  if (!res.ok) return { kind: 'error', reason: 'other' };
  try {
    const page = (await res.json()) as SharedProject;
    if (!page || typeof page !== 'object' || (page.state !== 'link' && page.state !== 'public')) return { kind: 'error', reason: 'other' };
    const parsed = parseProjectFile(JSON.stringify(page.document));
    if (!parsed.ok) return { kind: 'error', reason: 'other' };
    return { kind: 'ok', page: { ...page, document: parsed.project } };
  } catch { return { kind: 'error', reason: 'other' }; }
}

/** The license's deed, for the shared page's license line (none for "all rights reserved"). */
export const LICENSE_URLS: Record<License, string | null> = {
  'CC-BY-4.0': 'https://creativecommons.org/licenses/by/4.0/',
  'CC-BY-SA-4.0': 'https://creativecommons.org/licenses/by-sa/4.0/',
  'CC-BY-NC-4.0': 'https://creativecommons.org/licenses/by-nc/4.0/',
  'CC0-1.0': 'https://creativecommons.org/publicdomain/zero/1.0/',
  'all-rights-reserved': null,
};

// ---- the report (DSA art. 16): `POST /reports`, no account, no cookie ----

/** The four things art. 16(2) asks for: the explanation, the exact location, who notifies, the good-faith statement. */
/** category 'csam': child sexual abuse (DSA art. 16(2)(c)); the name and the email may then be empty. */
export interface ReportInput { url: string; explanation: string; name: string; email: string; goodFaith: boolean; lang: 'en' | 'ro'; category?: 'other' | 'csam' }
export type ReportResult = { kind: 'ok'; id: number } | { kind: 'error'; code: string; retryAfter: number | null };

export async function sendReport(base: string | null, input: ReportInput, fetchFn: Fetch = (i, init) => fetch(i, init)): Promise<ReportResult> {
  if (!base) return { kind: 'error', code: 'off', retryAfter: null };
  let res: Response;
  try {
    res = await fetchFn(`${base}reports`, { method: 'POST', credentials: 'omit', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
  } catch { return { kind: 'error', code: 'network', retryAfter: null }; }
  let data: { id?: number; code?: string } = {};
  try { data = ((await res.json()) ?? {}) as typeof data; } catch { /* an empty body */ }
  if (res.ok) return { kind: 'ok', id: Number(data.id) || 0 };
  const ra = Number(res.headers.get('Retry-After'));
  return { kind: 'error', code: data.code ?? 'other', retryAfter: Number.isFinite(ra) && ra > 0 ? ra : null };
}
