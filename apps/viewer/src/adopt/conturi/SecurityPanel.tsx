// "Sign-in and security" in My account: the address not confirmed yet (with "Send the confirmation again"), change the
// password (with the current one; every other device is signed out, a notice is mailed), change the email (with the
// password; confirmed by a link on the new address, the old one is told). Two <details> so the panel stays short; each
// form has labelled fields, errors on their field, and a polite status. An account with no password (made with Google)
// has no "Change password"; "Change email address" needs the password and a mail, so it shows only with both (`mail`
// from /auth/me). A Google-only account reads "You sign in with Google." instead. An older service that says nothing
// keeps both forms.
import { useId, useRef, useState, type FormEvent } from 'react';
import { AccountsError, isEmail, passwordLength, PASSWORD_MIN, type Account, type AccountsClient } from './core';
import { PASSWORD_STRINGS } from './passwordStrings';

const h3 = { fontSize: 16, margin: '16px 0 6px' } as const;
const summary = { minHeight: 44, display: 'flex', alignItems: 'center', cursor: 'pointer', fontWeight: 600 } as const;

export default function SecurityPanel({ client, lang, account, onAccount }: { client: AccountsClient; lang: 'en' | 'ro'; account: Account; onAccount: (a: Account) => void }) {
  const t = PASSWORD_STRINGS[lang], id = useId();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [errors, setErrors] = useState<Partial<Record<'current' | 'next' | 'newEmail' | 'emailPassword', string>>>({});
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const refs = { current: useRef<HTMLInputElement>(null), next: useRef<HTMLInputElement>(null), newEmail: useRef<HTMLInputElement>(null), emailPassword: useRef<HTMLInputElement>(null) };

  const fieldError = (f: keyof typeof refs, text: string) => { setErrors({ [f]: text }); requestAnimationFrame(() => refs[f].current?.focus()); };
  const say = (e: unknown, where: 'password' | 'email') => {
    if (!(e instanceof AccountsError)) { setError(t.other); return; }
    if (e.code === 'current-wrong') { fieldError(where === 'password' ? 'current' : 'emailPassword', t.currentWrong); return; }
    if (e.code === 'password-short') { fieldError('next', t.passwordShort(passwordLength(next))); return; }
    if (e.code === 'email') { fieldError('newEmail', t.emailFormat); return; }
    if (e.code === 'email-same') { fieldError('newEmail', t.emailSame); return; }
    setError(e.code === 'rate-limit' ? t.rateLimit(e.retryAfter) : e.code === 'no-password' ? t.noPassword : e.code === 'mail' ? t.mail : e.status === 0 ? t.network : t.other);
  };
  const run = (fn: () => Promise<void>, where: 'password' | 'email') => {
    setBusy(true); setError(''); setStatus(''); setErrors({});
    void (async () => { try { await fn(); } catch (e) { say(e, where); } finally { setBusy(false); } })();
  };

  const changePassword = (e: FormEvent) => {
    e.preventDefault(); setErrors({});
    if (!current) { fieldError('current', t.passwordEmpty); return; }
    const n = passwordLength(next);
    if (n < PASSWORD_MIN) { fieldError('next', n ? t.passwordShort(n) : t.passwordEmpty); return; }
    run(async () => { onAccount(await client.changePassword(current, next, lang)); setCurrent(''); setNext(''); setStatus(t.passwordChanged); }, 'password');
  };
  const changeEmail = (e: FormEvent) => {
    e.preventDefault(); setErrors({});
    const a = newEmail.trim();
    if (!a) { fieldError('newEmail', t.emailEmpty); return; }
    if (!isEmail(a)) { fieldError('newEmail', t.emailFormat); return; }
    if (a.toLowerCase() === account.email) { fieldError('newEmail', t.emailSame); return; }
    if (!emailPassword) { fieldError('emailPassword', t.passwordEmpty); return; }
    run(async () => { const r = await client.changeEmail(a, emailPassword, lang); setEmailPassword(''); setNewEmail(''); setStatus(t.emailAsked(a, r.expiresInHours)); }, 'email');
  };
  const resend = () => run(async () => { await client.resend(account.email, lang); setStatus(t.resent); }, 'email');

  const input = (f: keyof typeof refs, label: string, type: string, value: string, set: (v: string) => void, auto: string, hint?: string) => (
    <div style={{ marginTop: 8 }}>
      <label htmlFor={`${id}-${f}`}>{label}</label>
      {hint && <p id={`${id}-${f}-hint`} className="od-acc-sub" style={{ margin: '0 0 4px', fontSize: 14 }}>{hint}</p>}
      {errors[f] && <p id={`${id}-${f}-err`} role="alert" className="od-acc-error">{errors[f]}</p>}
      <input id={`${id}-${f}`} ref={refs[f]} type={type} autoComplete={auto} value={value} onChange={(e) => set(e.target.value)} maxLength={type === 'email' ? 254 : 256}
        spellCheck={false} autoCapitalize="none" aria-invalid={!!errors[f]}
        aria-describedby={[hint ? `${id}-${f}-hint` : '', errors[f] ? `${id}-${f}-err` : ''].filter(Boolean).join(' ') || undefined} />
    </div>
  );

  return (
    <section aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`} style={h3}>{t.securityTitle}</h3>
      <div role="status" aria-live="polite" style={{ minHeight: 20 }}>{status}</div>
      {error && <p role="alert" className="od-acc-error">{error}</p>}
      {account.emailConfirmed === false && (
        <div className="od-acc-banner">
          <p>{t.unconfirmed(account.email)}</p>
          <button type="button" className="od-acc-btn" onClick={resend} disabled={busy}>{t.resend}</button>
        </div>
      )}
      {account.google && account.hasPassword === false && <p className="od-acc-sub">{t.withGoogle}</p>}
      {account.hasPassword !== false && (<details>
        <summary style={summary}>{t.changePassword}</summary>
        <form onSubmit={changePassword} noValidate>
          {input('current', t.currentPassword, 'password', current, setCurrent, 'current-password')}
          {input('next', t.newPassword, 'password', next, setNext, 'new-password', t.passwordHint)}
          <button type="submit" className="od-acc-btn" style={{ marginTop: 8 }} disabled={busy}>{t.changePassword}</button>
        </form>
      </details>)}
      {account.hasPassword !== false && account.mail !== false && (<details>
        <summary style={summary}>{t.changeEmail}</summary>
        <form onSubmit={changeEmail} noValidate>
          {input('newEmail', t.newEmail, 'email', newEmail, setNewEmail, 'email')}
          {input('emailPassword', t.password, 'password', emailPassword, setEmailPassword, 'current-password')}
          <button type="submit" className="od-acc-btn" style={{ marginTop: 8 }} disabled={busy}>{t.changeEmail}</button>
        </form>
      </details>)}
    </section>
  );
}
