// Screens: Sign in | Create account (16+, the terms, Turnstile) | Forgot password | Check your email | a new password
// from the reset link | the confirmation link being opened. One heading per screen, the focus on its first field,
// every error tied to its field (aria-invalid + aria-describedby, role=alert) and every "sent" in a polite live
// region. No answer says whether an address has an account: the service answers the same, and so do these screens.
// What the service offers (GET /auth/providers, its ACCOUNTS_MODE) is asked once when the dialog opens: "off" shows
// "Sign-in is closed for now." and no form; no email sign-up hides "Create an account"; no mail hides "Forgot
// password?". With `googleButton` (?f=google) and the service saying Google is on, "Sign in with Google" sits under
// the sign-in and the create-account forms; the way back from Google signs in, or (a new person) asks 16+ and the
// terms first.
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode, type SyntheticEvent } from 'react';
import { AccountsError, isEmail, passwordLength, PASSWORD_MIN, type Account, type AccountsClient, type EmailLink } from './core';
import { FLOW_STRINGS } from './flowStrings';
import type { GoogleReturn } from './google';
import GoogleButton from './GoogleButton';
import { GOOGLE_STRINGS } from './googleStrings';
import { PASSWORD_STRINGS } from './passwordStrings';
import { Turnstile } from './Turnstile';
import './account.css';

type Step = 'signin' | 'signup' | 'forgot' | 'sentSignup' | 'sentForgot' | 'reset' | 'link' | 'google';
type Field = 'email' | 'password' | 'age' | 'terms' | 'captcha';

export interface PasswordDialogProps {
  client: AccountsClient | null;
  lang: 'en' | 'ro';
  /** Signed in (by password, by the confirmation link, or after a reset). `note` is what to announce. */
  onDone: (account: Account, created: boolean, note?: string) => void;
  onClose: () => void;
  /** A link from a mail (#od-confirm, #od-reset, #od-email), used once. */
  link?: EmailLink | null;
  onLinkUsed?: () => void;
  /** Cloudflare Turnstile's site key (VITE_TURNSTILE_SITE); none = no widget (local dev, where the service skips it). */
  siteKey?: string | null;
  /** The first screen when there is no link. */
  start?: 'signin' | 'signup';
  extra?: ReactNode;
  /** Show "Sign in with Google" (the `?f=google` flag); it shows only if the service also says Google is on. */
  googleButton?: boolean;
  /** The way back from Google, used once. */
  google?: GoogleReturn | null;
  onGoogleUsed?: () => void;
  /** Where the browser goes (tests pass a stand-in). */
  navigate?: (url: string) => void;
}

export default function PasswordDialog({ client, lang, onDone, onClose, link = null, onLinkUsed, siteKey = null, start = 'signin', extra,
  googleButton = false, google = null, onGoogleUsed, navigate = (u) => window.location.assign(u) }: PasswordDialogProps) {
  const t = PASSWORD_STRINGS[lang], g = GOOGLE_STRINGS[lang], id = useId();
  const [step, setStep] = useState<Step>(link && client ? (link.kind === 'reset' ? 'reset' : 'link')
    : google && client ? (google.kind === 'new' ? 'google' : google.kind === 'error' ? 'signin' : 'link') : start);
  const [googleOn, setGoogleOn] = useState(false);
  // False once the service says it sends no mail: "Forgot password?", "Send again" and the way to the forgot
  // screen are hidden. Unknown (an older service, or no providers request) keeps them, as before.
  const [mailOn, setMailOn] = useState(true);
  // The service says whether the email + password sign-up is open (null = not answered yet: the "Create an account"
  // link waits for the answer; an older service without the field keeps it, as before), and whether sign-in is
  // closed altogether ("off": one sentence, no form)
  const [passwordSignUp, setPasswordSignUp] = useState<boolean | null>(null);
  const [closed, setClosed] = useState(false);
  const [googleEmail, setGoogleEmail] = useState('');
  const [googleToken] = useState(() => (google?.kind === 'new' ? google.token : null));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [age, setAge] = useState(false);
  const [terms, setTerms] = useState(false);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [captchaKey, setCaptchaKey] = useState(0);
  const [fieldError, setFieldError] = useState<{ field: Field; text: string } | null>(null);
  const [error, setError] = useState(() => (google?.kind === 'error' && client ? (GOOGLE_STRINGS[lang].errors[google.reason] ?? GOOGLE_STRINGS[lang].errors.other) : ''));
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null), head = useRef<HTMLHeadingElement>(null);
  const refs = { email: useRef<HTMLInputElement>(null), password: useRef<HTMLInputElement>(null), age: useRef<HTMLInputElement>(null), terms: useRef<HTMLInputElement>(null) };
  const [resetToken] = useState(() => (link?.kind === 'reset' ? link.token : null));

  useEffect(() => {
    const d = dialog.current;
    if (!d) return undefined;
    try { if (!d.open) d.showModal(); } catch { d.setAttribute('open', ''); }
    return undefined;
  }, []);
  // each screen puts the focus on its first field (the heading on the screens that only say something)
  useEffect(() => {
    const target = step === 'signin' || step === 'signup' || step === 'forgot' ? refs.email : step === 'reset' ? refs.password : step === 'google' ? refs.age : head;
    target.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);
  // sign-in closed (ACCOUNTS_MODE off): the form is gone, so the focus goes to the heading; the dialog describes itself with the sentence
  useEffect(() => { if (closed) head.current?.focus(); }, [closed]);
  // a confirmation link (a new account, or a new address) signs in by itself
  useEffect(() => {
    if (!link || !client) return undefined;
    onLinkUsed?.();
    if (link.kind === 'reset') return undefined;
    let alive = true;
    (async () => {
      try {
        const r = await client.confirm(link.token, lang);
        if (alive) onDone(r.account, r.confirmed === 'account', r.confirmed === 'account' ? t.confirmedAccount : t.confirmedEmail(r.account.email));
      } catch (e) {
        if (!alive) return;
        setStep('signin'); setError(message(e));
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // What the service offers, asked once when the dialog opens (R-AUTH-1: the person pressed "Sign in"; nothing before).
  // The Google button only when the build shows it (googleButton) AND the service has Google on.
  useEffect(() => {
    if (!client) return undefined;
    let alive = true;
    void client.providers().then((p) => {
      if (!alive) return;
      setGoogleOn(googleButton && p.google);
      setMailOn(p.mail !== false);
      setPasswordSignUp(p.passwordSignup !== false && p.mode !== 'off');
      if (p.mode === 'off') setClosed(true);
      else if (p.passwordSignup === false) setStep((s) => (s === 'signup' ? 'signin' : s));
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Back from Google. Signed in already (the service set the session): read the account. A new person: ask the
  // service for the address to show, then the two boxes. A refusal: its message on the sign-in screen.
  useEffect(() => {
    if (!google || !client) return undefined;
    onGoogleUsed?.();
    if (google.kind === 'error') return undefined;
    let alive = true;
    (async () => {
      try {
        if (google.kind === 'new') {
          const r = await client.googleComplete(google.token, false, false, lang);
          if (alive) setGoogleEmail(r.email ?? '');
          return;
        }
        const a = await client.me();
        if (!alive) return;
        if (a) onDone(a, false, google.kind === 'linked' ? g.linked : undefined);
        else { setStep('signin'); setError(g.errors.other); }
      } catch (e) {
        if (!alive) return;
        setStep('signin');
        setError(e instanceof AccountsError && (e.code === 'link-expired' || e.code === 'link-invalid') ? g.errors.expired : g.errors.other);
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = () => { const d = dialog.current; if (d?.open) d.close(); else onClose(); };
  const onCancel = (e: SyntheticEvent) => { e.preventDefault(); close(); };
  const go = (s: Step) => { setFieldError(null); setError(''); setStatus(''); setPassword(''); setShow(false); setStep(s); };

  function message(e: unknown): string {
    if (!(e instanceof AccountsError)) return t.other;
    if (e.status === 0 || e.code === 'network') return t.network;
    const byCode: Record<string, string> = { credentials: t.credentials, captcha: t.captcha, 'link-expired': t.linkExpired, 'link-invalid': t.linkInvalid,
      'email-taken': t.emailTaken, mail: t.mail, email: t.emailFormat, 'needs-age': t.ageMissing, 'needs-terms': t.termsMissing,
      'password-short': t.passwordShort(passwordLength(password)), 'password-long': t.passwordLong, 'password-missing': t.passwordEmpty };
    if (e.code === 'rate-limit') return t.rateLimit(e.retryAfter);
    if (e.code === 'accounts-off') { setClosed(true); return t.closed; }   // switched off while the dialog was open
    return byCode[e.code] ?? t.other;
  }
  /** Where a refusal of the service belongs: on its field, else at the top. */
  const fieldOf = (code: string): Field | null => (code === 'email' ? 'email' : code.startsWith('password-') || code === 'credentials' ? 'password'
    : code === 'needs-age' ? 'age' : code === 'needs-terms' ? 'terms' : code === 'captcha' ? 'captcha' : null);
  const fail = (field: Field, text: string) => {
    setFieldError({ field, text });
    if (field !== 'captcha') requestAnimationFrame(() => refs[field].current?.focus());
  };
  const run = (fn: () => Promise<void>) => {
    setBusy(true); setError(''); setStatus('');
    void (async () => {
      try { await fn(); } catch (e) {
        const f = e instanceof AccountsError ? fieldOf(e.code) : null;
        if (f) fail(f, message(e)); else setError(message(e));
        if (e instanceof AccountsError && e.code === 'captcha') { setCaptcha(null); setCaptchaKey((k) => k + 1); }
      } finally { setBusy(false); }
    })();
  };
  const checkEmail = (): string | null => {
    const a = email.trim();
    if (!a) { fail('email', t.emailEmpty); return null; }
    if (!isEmail(a)) { fail('email', t.emailFormat); return null; }
    return a;
  };
  const checkNewPassword = (): boolean => {
    const n = passwordLength(password);
    if (!n) { fail('password', t.passwordEmpty); return false; }
    if (n < PASSWORD_MIN) { fail('password', t.passwordShort(n)); return false; }
    if (n > 256) { fail('password', t.passwordLong); return false; }
    return true;
  };

  const signIn = (e: FormEvent) => {
    e.preventDefault(); setFieldError(null);
    const a = checkEmail(); if (!a) return;
    if (!password) { fail('password', t.passwordEmpty); return; }
    run(async () => { onDone(await client!.login(a, password), false); });
  };
  const signUp = (e: FormEvent) => {
    e.preventDefault(); setFieldError(null);
    const a = checkEmail(); if (!a) return;
    if (!checkNewPassword()) return;
    if (!age) { fail('age', t.ageMissing); return; }
    if (!terms) { fail('terms', t.termsMissing); return; }
    if (siteKey && !captcha) { fail('captcha', t.captcha); return; }
    run(async () => {
      const r = await client!.signup({ email: a, password, ageConfirmed: true, termsAccepted: true, turnstile: captcha, lang });
      setPassword(''); setStep('sentSignup'); setStatus(t.sentSignUp(a, r.expiresInHours));
    });
  };
  const forgot = (e: FormEvent) => {
    e.preventDefault(); setFieldError(null);
    const a = checkEmail(); if (!a) return;
    run(async () => { const r = await client!.forgot(a, lang); setStep('sentForgot'); setStatus(t.sentForgot(a, r.expiresInMinutes)); });
  };
  const resend = () => run(async () => { await client!.resend(email.trim(), lang); setStatus(''); requestAnimationFrame(() => setStatus(t.resent)); });
  const reset = (e: FormEvent) => {
    e.preventDefault(); setFieldError(null);
    if (!checkNewPassword() || !resetToken) return;
    run(async () => {
      try { onDone(await client!.reset(resetToken, password, lang), false, t.resetDone); } catch (err) {
        if (err instanceof AccountsError && (err.code === 'link-expired' || err.code === 'link-invalid')) { go(mailOn ? 'forgot' : 'signin'); setError(message(err)); return; }
        throw err;
      }
    });
  };

  const googleFinish = (e: FormEvent) => {
    e.preventDefault(); setFieldError(null);
    if (!age) { fail('age', t.ageMissing); return; }
    if (!terms) { fail('terms', t.termsMissing); return; }
    run(async () => {
      try {
        const r = await client!.googleComplete(googleToken!, true, true, lang);
        if (r.account) onDone(r.account, !!r.created);
      } catch (err) {
        if (err instanceof AccountsError && (err.code === 'link-expired' || err.code === 'link-invalid')) { go('signin'); setError(g.errors.expired); return; }
        if (err instanceof AccountsError && g.errors[err.code]) { setError(g.errors[err.code]); return; }
        throw err;
      }
    });
  };
  const googleBlock = (label: string) => (googleOn ? (
    <>
      <p className="od-acc-or" aria-hidden="true">{g.or}</p>
      <GoogleButton label={label} onClick={() => navigate(client!.googleStartUrl(lang))} disabled={busy} />
    </>
  ) : null);

  const titles: Record<Step, string> = { signin: t.signInTitle, signup: t.signUpTitle, forgot: t.forgotTitle, sentSignup: t.checkTitle, sentForgot: t.checkTitle, reset: t.resetTitle, link: google && !link ? g.finishTitle : t.linkTitle, google: g.finishTitle };
  const err = (f: Field) => (fieldError?.field === f ? fieldError.text : '');
  const errId = (f: Field) => `${id}-${f}-err`;
  const described = (f: Field, ...more: string[]) => [...more, err(f) ? errId(f) : ''].filter(Boolean).join(' ') || undefined;

  const emailField = (
    <>
      <label htmlFor={`${id}-email`}>{t.email}</label>
      {err('email') && <p id={errId('email')} role="alert" className="od-acc-error">{err('email')}</p>}
      <input id={`${id}-email`} ref={refs.email} type="email" name="email" autoComplete={step === 'signup' ? 'email' : 'username'} inputMode="email"
        spellCheck={false} autoCapitalize="none" autoCorrect="off" maxLength={254} required value={email} onChange={(e) => setEmail(e.target.value)}
        aria-invalid={!!err('email')} aria-describedby={described('email')} />
    </>
  );
  const passwordField = (isNew: boolean) => (
    <>
      <label htmlFor={`${id}-password`} style={{ marginTop: 12 }}>{isNew && step === 'reset' ? t.newPassword : t.password}</label>
      {isNew && <p id={`${id}-pwhint`} className="od-acc-sub" style={{ margin: '0 0 4px' }}>{t.passwordHint}</p>}
      {err('password') && <p id={errId('password')} role="alert" className="od-acc-error">{err('password')}</p>}
      <input id={`${id}-password`} ref={refs.password} type={show ? 'text' : 'password'} name="password" autoComplete={isNew ? 'new-password' : 'current-password'}
        spellCheck={false} autoCapitalize="none" autoCorrect="off" maxLength={256} required value={password} onChange={(e) => setPassword(e.target.value)}
        aria-invalid={!!err('password')} aria-describedby={described('password', ...(isNew ? [`${id}-pwhint`] : []))} />
      <div className="od-acc-check" style={{ marginTop: 4 }}>
        <input id={`${id}-show`} type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
        <label htmlFor={`${id}-show`} style={{ fontWeight: 400 }}>{t.show}</label>
      </div>
    </>
  );

  return (
    <dialog ref={dialog} className="od-acc od-acc-dialog" aria-labelledby={`${id}-h`} aria-describedby={closed ? `${id}-closed` : undefined} aria-busy={busy} onCancel={onCancel} onClose={onClose}>
      <div className="od-acc-head">
        <h2 id={`${id}-h`} ref={head} tabIndex={-1}>{titles[step]}</h2>
        <button type="button" className="od-acc-x" aria-label={FLOW_STRINGS[lang].close} onClick={close}>×</button>
      </div>
      <div role="status" aria-live="polite" className={step === 'sentSignup' || step === 'sentForgot' ? undefined : 'od-acc-hidden'}>
        {status && <p>{status}</p>}
      </div>
      {error && !(closed && error === t.closed) && <p role="alert" className="od-acc-error">{error}</p>}
      {!client && <p>{FLOW_STRINGS[lang].notConfigured}</p>}
      {client && closed && <p id={`${id}-closed`}>{t.closed}</p>}

      {client && !closed && step === 'link' && <p>{google && !link ? g.finishBusy : t.linkBusy}</p>}

      {client && !closed && step === 'signin' && (
        <>
          <form onSubmit={signIn} noValidate>
            {emailField}
            {passwordField(false)}
            <button type="submit" className="od-acc-primary" disabled={busy}>{t.signIn}</button>
          </form>
          {googleBlock(g.signIn)}
          {passwordSignUp === false && googleOn && <p className="od-acc-fine">{g.newWithGoogle}</p>}
          <div className="od-acc-links">
            {mailOn && <button type="button" className="od-acc-link" onClick={() => go('forgot')}>{t.toForgot}</button>}
            {passwordSignUp === true && <button type="button" className="od-acc-link" onClick={() => go('signup')}>{t.toSignUp}</button>}
          </div>
          {extra}
        </>
      )}

      {client && !closed && step === 'signup' && passwordSignUp !== false && (
        <>
          <form onSubmit={signUp} noValidate>
            {emailField}
            {passwordField(true)}
            {err('age') && <p id={errId('age')} role="alert" className="od-acc-error">{err('age')}</p>}
            <div className="od-acc-check" style={{ marginTop: 8 }}>
              <input id={`${id}-age`} ref={refs.age} type="checkbox" checked={age} onChange={(e) => setAge(e.target.checked)} aria-invalid={!!err('age')} aria-describedby={described('age')} />
              <label htmlFor={`${id}-age`}>{t.ageBox}</label>
            </div>
            {err('terms') && <p id={errId('terms')} role="alert" className="od-acc-error">{err('terms')}</p>}
            <div className="od-acc-check">
              <input id={`${id}-terms`} ref={refs.terms} type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} aria-invalid={!!err('terms')} aria-describedby={described('terms')} />
              <label htmlFor={`${id}-terms`}>{t.termsBox}</label>
            </div>
            <p className="od-acc-fine" style={{ marginTop: 0 }}><a href={t.termsHref} target="_blank" rel="noopener">{t.termsLink}</a> · <a href={t.privacyHref} target="_blank" rel="noopener">{t.privacyLink}</a></p>
            {siteKey && (
              <>
                {err('captcha') && <p id={errId('captcha')} role="alert" className="od-acc-error">{err('captcha')}</p>}
                <Turnstile key={captchaKey} siteKey={siteKey} lang={lang} label={t.captchaLabel} onToken={setCaptcha} />
              </>
            )}
            <button type="submit" className="od-acc-primary" disabled={busy}>{t.create}</button>
          </form>
          {googleBlock(g.signUp)}
          <div className="od-acc-links">
            <button type="button" className="od-acc-link" onClick={() => go('signin')}>{t.toSignIn}</button>
          </div>
        </>
      )}

      {client && !closed && step === 'forgot' && mailOn && (
        <>
          <form onSubmit={forgot} noValidate>
            {emailField}
            <button type="submit" className="od-acc-primary" disabled={busy}>{t.sendLink}</button>
          </form>
          <div className="od-acc-links"><button type="button" className="od-acc-link" onClick={() => go('signin')}>{t.back}</button></div>
        </>
      )}

      {client && (step === 'sentSignup' || step === 'sentForgot') && (
        <>
          <p className="od-acc-sub">{t.notThere}</p>
          <div className="od-acc-links">
            {step === 'sentSignup' && mailOn && <button type="button" className="od-acc-link" onClick={resend} disabled={busy}>{t.resend}</button>}
            <button type="button" className="od-acc-link" onClick={() => go('signin')}>{t.back}</button>
          </div>
        </>
      )}

      {client && !closed && step === 'google' && (
        <form onSubmit={googleFinish} noValidate>
          {googleEmail && <p>{g.finishFor(googleEmail)}</p>}
          {err('age') && <p id={errId('age')} role="alert" className="od-acc-error">{err('age')}</p>}
          <div className="od-acc-check" style={{ marginTop: 8 }}>
            <input id={`${id}-age`} ref={refs.age} type="checkbox" checked={age} onChange={(e) => setAge(e.target.checked)} aria-invalid={!!err('age')} aria-describedby={described('age')} />
            <label htmlFor={`${id}-age`}>{t.ageBox}</label>
          </div>
          {err('terms') && <p id={errId('terms')} role="alert" className="od-acc-error">{err('terms')}</p>}
          <div className="od-acc-check">
            <input id={`${id}-terms`} ref={refs.terms} type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} aria-invalid={!!err('terms')} aria-describedby={described('terms')} />
            <label htmlFor={`${id}-terms`}>{t.termsBox}</label>
          </div>
          <p className="od-acc-fine" style={{ marginTop: 0 }}><a href={t.termsHref} target="_blank" rel="noopener">{t.termsLink}</a> · <a href={t.privacyHref} target="_blank" rel="noopener">{t.privacyLink}</a></p>
          <button type="submit" className="od-acc-primary" disabled={busy}>{t.create}</button>
        </form>
      )}

      {client && !closed && step === 'reset' && (
        <form onSubmit={reset} noValidate>
          {passwordField(true)}
          <button type="submit" className="od-acc-primary" disabled={busy}>{t.savePassword}</button>
        </form>
      )}
    </dialog>
  );
}
