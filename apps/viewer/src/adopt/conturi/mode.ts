// Which sign-in the account screens offer: email + password by default; the email code only when the build says
// VITE_ACCOUNTS_SIGNIN=code (the service has the codes off in every ACCOUNTS_MODE: kept for later).
export type SignInMode = 'password' | 'code';

let mode: SignInMode = (import.meta.env.VITE_ACCOUNTS_SIGNIN as string | undefined) === 'code' ? 'code' : 'password';
export const signInMode = (): SignInMode => mode;
/** Tests only. */
export function setSignInMode(m: SignInMode): void { mode = m; }

// Whether the email + password sign-up is open is no longer a build setting: the service says it (GET
// /auth/providers, its ACCOUNTS_MODE), asked when the sign-in dialog opens (PasswordDialog.tsx).

/** Cloudflare Turnstile's public site key for the sign-up form; none = no widget (local dev). */
export const turnstileSiteKey = (): string | null => (import.meta.env.VITE_TURNSTILE_SITE as string | undefined) || null;
