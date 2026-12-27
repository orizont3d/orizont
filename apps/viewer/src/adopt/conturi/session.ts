// No request is made here: the account is known only after the person opened the panel or signed in (R-AUTH-1,
// C-11). A one-character hint in localStorage ("1", no email, no id) lets the button say "Account" after a reload;
// the first menu choice then asks the service.
import { accountsBase, createClient, type Account, type AccountsClient } from './core';
import { HINT_KEY } from '@orizont3d/viewer/adopt/conturi/gate';

let client: AccountsClient | null | undefined;
export function sharedClient(): AccountsClient | null {
  if (client === undefined) {
    const base = accountsBase(import.meta.env.VITE_ACCOUNTS_URL as string | undefined);
    client = base ? createClient(base) : null;
  }
  return client;
}
/** Tests only. */
export function setSharedClient(c: AccountsClient | null): void { client = c; }

const HINT = HINT_KEY;
const readHint = () => { try { return localStorage.getItem(HINT) === '1'; } catch { return false; } };
const writeHint = (on: boolean) => { try { if (on) localStorage.setItem(HINT, '1'); else localStorage.removeItem(HINT); } catch { /* blocked storage */ } };

/** undefined = not known in this page (no request made yet); null = signed out; an Account = signed in. */
let account: Account | null | undefined;
const listeners = new Set<() => void>();
export const getAccount = () => account;
export const wasSignedIn = () => account === undefined && readHint();
export function setAccount(a: Account | null): void {
  account = a; writeHint(!!a);
  listeners.forEach((l) => l());
}
export function subscribe(l: () => void): () => void { listeners.add(l); return () => { listeners.delete(l); }; }
/** Tests only. */
export function resetSession(): void { account = undefined; writeHint(false); listeners.forEach((l) => l()); }
