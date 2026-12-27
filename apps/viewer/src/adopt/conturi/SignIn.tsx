// The sign-in the account screens open: the email + password dialog (PasswordDialog.tsx) by default, the email code
// dialog (SignInDialog.tsx) when the build chose it (mode.ts). Both take the same onDone / onClose.
import { googleButtonOn } from '@orizont3d/viewer/core/google-signin-flag';
import type { Account, EmailLink } from './core';
import type { GoogleReturn } from './google';
import { signInMode, turnstileSiteKey } from './mode';
import PasswordDialog from './PasswordDialog';
import SignInDialog, { type SignInDialogProps } from './SignInDialog';

export interface SignInProps extends Omit<SignInDialogProps, 'onDone'> {
  onDone: (account: Account, created: boolean, note?: string) => void;
  /** A link from a mail of the password sign-in (#od-confirm, #od-reset, #od-email). */
  emailLink?: EmailLink | null;
  onEmailLinkUsed?: () => void;
  /** The way back from Google (#od-google=..., #od-google-new=...), used once. */
  google?: GoogleReturn | null;
  onGoogleUsed?: () => void;
}

export default function SignIn({ emailLink = null, onEmailLinkUsed, google = null, onGoogleUsed, ...p }: SignInProps) {
  if (signInMode() === 'code') return <SignInDialog {...p} />;
  return <PasswordDialog client={p.client} lang={p.lang} onDone={p.onDone} onClose={p.onClose} link={emailLink} onLinkUsed={onEmailLinkUsed}
    siteKey={turnstileSiteKey()} extra={p.extra} google={google} onGoogleUsed={onGoogleUsed} googleButton={googleButtonOn({ publicBuild: import.meta.env.VITE_PUBLIC === '1', accountsUrl: import.meta.env.VITE_ACCOUNTS_URL as string | undefined })} />;
}
