// "Sign in with Google". The public build built with the accounts service's address (VITE_ACCOUNTS_URL) offers the
// Google button to everyone, no flag; the private and dev builds still need `?f=google` (also in a list:
// `?f=conturi,google`). Either way the button shows only when the accounts service says it has Google on (GET
// /auth/providers): GOOGLE_SIGNIN on the Worker is the one on / off switch per environment. Read once when the app
// loads (link-flags.ts), because the app rewrites the link. Without the flag nothing changes: no button, no request.
// The way back from Google (#od-google=...) is read with or without the flag: it only exists when the service sent the
// person to Google.
export const GOOGLE_SIGNIN_FLAG_ID = 'google';
export const GOOGLE_SIGNIN_FLAG = { enabled: false };

/** True when the query string carries `f=google` (alone, repeated or in a comma list). */
export function googleSignInOn(search: string = typeof location !== 'undefined' ? location.search : ''): boolean {
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim().toLowerCase()).includes(GOOGLE_SIGNIN_FLAG_ID);
}

/** Whether the sign-in dialog may offer the Google button (it then still asks /auth/providers). */
export function googleButtonOn(build: { publicBuild: boolean; accountsUrl: string | undefined }, flag: boolean = GOOGLE_SIGNIN_FLAG.enabled): boolean {
  return (build.publicBuild && !!build.accountsUrl) || flag;
}
