// The strings of "Sign in with Google". The button's own words are Google's (its branding guidelines list "Sign in
// with Google" / "Sign up with Google" and their translations, which are formal in Romanian); the rest is the app's
// voice. No message says whether an address has an account.
export const GOOGLE_STRINGS = {
  en: {
    signIn: 'Sign in with Google',
    signUp: 'Sign up with Google',
    or: 'or',
    finishTitle: 'Finish with Google',
    finishFor: (email: string) => `You are creating a MapTheClouds account for ${email}. Google has confirmed this address.`,
    finishBusy: 'Checking your Google sign-in...',
    linked: 'Signed in. Your Google account is now linked to your MapTheClouds account; a notice went to your email.',
    newWithGoogle: 'New here? Sign in with Google to create your account.',
    errors: {
      state: 'The Google sign-in took too long or was started in another tab. Try again.',
      cancelled: 'The Google sign-in was canceled.',
      unverified: 'Google has not verified this email address, so it cannot be used to sign in here.',
      'not-invited': 'Accounts are by invitation for now.',
      'linked-other': 'This address already signs in with another Google account. Use that one, or your password.',
      'link-off': 'This address already has a MapTheClouds account. Google cannot be added to it yet: for now, sign in with your email and password, or try Google again later.',
      expired: 'This step has expired. Sign in with Google again.',
      other: 'The Google sign-in did not work. Try again.',
    } as Record<string, string>,
  },
  ro: {
    signIn: 'Conectați-vă cu Google',
    signUp: 'Înscrieți-vă cu Google',
    or: 'sau',
    finishTitle: 'Finalizează cu Google',
    finishFor: (email: string) => `Îți faci un cont MapTheClouds pentru ${email}. Google a confirmat această adresă.`,
    finishBusy: 'Se verifică conectarea cu Google...',
    linked: 'Ești conectat. Contul tău Google e acum legat de contul MapTheClouds; ți-am trimis un mesaj pe email.',
    newWithGoogle: 'Ești nou aici? Conectează-te cu Google ca să îți faci contul.',
    errors: {
      state: 'Conectarea cu Google a durat prea mult sau a fost pornită în alt tab. Încearcă din nou.',
      cancelled: 'Conectarea cu Google a fost anulată.',
      unverified: 'Google nu a verificat această adresă de email, deci nu poate fi folosită pentru conectare aici.',
      'not-invited': 'Conturile sunt deocamdată pe invitație.',
      'linked-other': 'Această adresă se conectează deja cu alt cont Google. Folosește-l pe acela sau parola.',
      'link-off': 'Această adresă are deja un cont MapTheClouds. Google nu poate fi adăugat încă la el: deocamdată conectează-te cu emailul și parola sau încearcă din nou cu Google mai târziu.',
      expired: 'Pasul a expirat. Conectează-te din nou cu Google.',
      other: 'Conectarea cu Google nu a mers. Încearcă din nou.',
    } as Record<string, string>,
  },
};
