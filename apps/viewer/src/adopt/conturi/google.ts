// The way back from "Sign in with Google". The accounts service sends the browser back to the app with the outcome in
// the fragment (never sent to a server, never in a log), read once and removed from the address bar (wiring.ts,
// withoutToken): #od-google=ok signed in (a Google account already linked) #od-google=linked signed in, Google just
// linked to the account of the same verified address (a notice was mailed) #od-google=error:<why> refused (state,
// cancelled, unverified, nonce, aud, exp, ...) #od-google-new=<token> a new person: the 16+ box and the terms first
// (/auth/google/complete)
export type GoogleReturn = { kind: 'ok' } | { kind: 'linked' } | { kind: 'error'; reason: string } | { kind: 'new'; token: string };

export function googleReturn(hash: string): GoogleReturn | null {
  const fresh = /(?:^#|&)od-google-new=([A-Za-z0-9_-]{20,128})(?:&|$)/.exec(hash);
  if (fresh) return { kind: 'new', token: fresh[1] };
  const m = /(?:^#|&)od-google=(ok|linked|error:([a-z-]{1,32}))(?:&|$)/.exec(hash);
  if (!m) return null;
  if (m[1] === 'ok' || m[1] === 'linked') return { kind: m[1] };
  return { kind: 'error', reason: m[2] };
}
