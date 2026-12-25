// Whether the topbar shows the account button, and a sign-in in progress kept across a page reload. Tiny and free of
// the service client, so the topbar (App.tsx, StudioApp.tsx) can ask it without loading the accounts chunk.
//
// Why: `?f=conturi` is read once per page load, and the start page rewrites the link without `f`. A reload on the
// globe (a dev server reload, or the person pressing F5) then loaded the page with no flag: the sign-in dialog
// vanished mid-code and the topbar had no account button at all, signed in or not. Now the flag is remembered for
// this tab (sessionStorage, "1" only), a signed-in hint keeps the button, and the dialog reopens on "Check your
// email" with the address kept while the code is still valid.

/** localStorage key of the signed-in hint ("1", no email, no id); session.ts writes it. */
export const HINT_KEY = 'od-account-hint';
const ON_KEY = 'od-accounts-on';
const PENDING_KEY = 'od-signin-pending';

const get = (s: () => Storage, k: string): string | null => { try { return s().getItem(k); } catch { return null; } };
const put = (s: () => Storage, k: string, v: string | null) => { try { if (v === null) s().removeItem(k); else s().setItem(k, v); } catch { /* blocked storage */ } };
const ses = () => sessionStorage, loc = () => localStorage;

/** True when the query string carries `f=conturi` (alone, repeated or in a comma list). Read from the link itself and
 *  not from the adopted tools' flags: the public build registers no adopted tool (adopt/registry.ts), so its flag list
 *  never contains `conturi`. */
export function conturiInLink(search: string): boolean {
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim().toLowerCase()).includes('conturi');
}
/** The link as the page loaded, read once when this module loads (before the app rewrites the link without `f`). */
const IN_LINK_AT_LOAD = conturiInLink(typeof location !== 'undefined' ? location.search : '');

/** The account button shows when `?f=conturi` was in this tab's link (kept after the link loses it) or the person is
 *  signed in on this browser (the hint). */
export function accountsOn(flags: readonly string[], inLink: boolean = IN_LINK_AT_LOAD): boolean {
  if (flags.includes('conturi') || inLink) { put(ses, ON_KEY, '1'); return true; }
  return get(ses, ON_KEY) === '1' || get(loc, HINT_KEY) === '1';
}

/** At launch "Sign in" shows for everyone. The public build shows the account button exactly when it was built with the
 *  accounts service's address (VITE_ACCOUNTS_URL), with no `?f=conturi`, and never without it (the default public build
 *  is unchanged). The private and dev builds keep the flag, the tab memory and the hint (accountsOn). */
export function accountButtonOn(build: { publicBuild: boolean; accountsUrl: string | undefined }, flags: readonly string[], inLink: boolean = IN_LINK_AT_LOAD): boolean {
  if (build.publicBuild) return !!build.accountsUrl;
  return accountsOn(flags, inLink);
}

export interface PendingSignIn { email: string; until: number }
/** The address and when its code runs out, for this tab only. */
export function savePending(email: string, minutes: number, now = Date.now()): void {
  put(ses, PENDING_KEY, JSON.stringify({ email, until: now + minutes * 60_000 }));
}
/** The sign-in in progress, or null when there is none or its code has run out. */
export function readPending(now = Date.now()): PendingSignIn | null {
  const raw = get(ses, PENDING_KEY);
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as PendingSignIn;
    if (typeof p.email === 'string' && p.email && typeof p.until === 'number' && p.until > now) return p;
  } catch { /* a broken value is dropped */ }
  put(ses, PENDING_KEY, null);
  return null;
}
export function clearPending(): void { put(ses, PENDING_KEY, null); }
