import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode, type SyntheticEvent } from 'react';
import { AccountsError, codeProblem, isEmail, normalizeCode, type Account, type AccountsClient, type VerifyResult } from './core';
import { FLOW_STRINGS } from './flowStrings';
import { readPending, savePending } from '@orizont3d/viewer/adopt/conturi/gate';
import './account.css';

type Step = 'email' | 'code' | 'age' | 'under16' | 'link';
type FieldError = { field: 'email' | 'code' | 'age' | 'terms'; text: string } | null;
type Proof = { kind: 'code'; code: string } | { kind: 'token'; token: string };

export interface SignInDialogProps {
  client: AccountsClient | null;
  lang: 'en' | 'ro';
  onDone: (account: Account, created: boolean) => void;
  /** Closed without signing in (the close button, Escape, "Back to the map"). */
  onClose: () => void;
  /** A sign-in link's token from the address (#od-signin=...), used once. */
  linkToken?: string | null;
  onLinkTokenUsed?: () => void;
  /** Seconds before "Send a new code" works again (the service allows 5 codes an hour per email). */
  cooldownSeconds?: number;
  extra?: ReactNode;
}

/** The countdown as shown: whole seconds left, rewritten every 10 s. */
export const TICK_MS = 10_000;

export default function SignInDialog({ client, lang, onDone, onClose, linkToken = null, onLinkTokenUsed, cooldownSeconds = 60, extra }: SignInDialogProps) {
  const t = FLOW_STRINGS[lang], id = useId();
  // a sign-in left on "Check your email" by a page reload comes back there, the address kept (gate.ts)
  const [pending] = useState(() => (linkToken || !client ? null : readPending()));
  const [step, setStep] = useState<Step>(linkToken && client ? 'link' : pending ? 'code' : 'email');
  const [email, setEmail] = useState(pending?.email ?? '');
  const [code, setCode] = useState('');
  const [age, setAge] = useState(false);
  const [terms, setTerms] = useState(false);
  const [minutes, setMinutes] = useState(() => (pending ? Math.max(1, Math.ceil((pending.until - Date.now()) / 60_000)) : 15));
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [proof, setProof] = useState<Proof | null>(null);
  const [fieldError, setFieldError] = useState<FieldError>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null), head = useRef<HTMLHeadingElement>(null);
  const emailRef = useRef<HTMLInputElement>(null), codeRef = useRef<HTMLInputElement>(null), ageRef = useRef<HTMLInputElement>(null), termsRef = useRef<HTMLInputElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);

  // open as a modal on mount; the host unmounts it to close
  useEffect(() => {
    const d = dialog.current;
    if (!d) return undefined;
    try { if (!d.open) d.showModal(); } catch { d.setAttribute('open', ''); }
    return undefined;
  }, []);
  // the focus goes to the field of each step (and to the heading while the link is checked)
  useEffect(() => {
    const target = { email: emailRef, code: codeRef, age: ageRef, under16: backRef, link: head }[step].current;
    target?.focus();
  }, [step]);
  useEffect(() => {
    if (!linkToken || !client) return undefined;
    let alive = true;
    onLinkTokenUsed?.();
    (async () => {
      try {
        const r = await client.verifyToken(linkToken);
        if (alive) after(r, { kind: 'token', token: linkToken });
      } catch (e) {
        if (!alive) return;
        setStep('email');
        setError(e instanceof AccountsError && e.code === 'code-expired' ? t.linkExpired : message(e, 'verify'));
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // the resend countdown: one render every 10 s, and one when it ends
  useEffect(() => {
    if (step !== 'code' || resendAt <= now) return undefined;
    const h = setTimeout(() => setNow(Date.now()), Math.min(TICK_MS, resendAt - now));
    return () => clearTimeout(h);
  }, [step, resendAt, now]);

  const close = () => { const d = dialog.current; if (d?.open) d.close(); else onClose(); };
  const onCancel = (e: SyntheticEvent) => { e.preventDefault(); close(); };

  function message(e: unknown, where: 'start' | 'verify'): string {
    if (!(e instanceof AccountsError)) return t.other;
    if (e.status === 0 || e.code === 'network') return t.network;
    if (e.code === 'rate-limit') return where === 'start' ? t.tooManyCodes(Math.max(1, Math.ceil((e.retryAfter ?? 3600) / 60))) : t.rateLimit(e.retryAfter);
    if (e.code === 'code-wrong') return t.codeWrong;
    if (e.code === 'code-expired') return t.codeExpired;
    if (e.code === 'code-locked') return t.codeLocked;
    if (e.code === 'not-invited') return t.notInvited;
    if (e.code === 'mail') return t.mail;
    if (e.code === 'email') return t.emailFormat;
    return t.other;
  }
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError(''); setStatus('');
    try { await fn(); } finally { setBusy(false); }
  };
  function after(r: VerifyResult, p: Proof) {
    if (!r.account) { setProof(p); setFieldError(null); setError(''); setStep('age'); return; }
    onDone(r.account, r.created);
  }
  const codeFieldError = (text: string) => {
    setFieldError({ field: 'code', text });
    requestAnimationFrame(() => { codeRef.current?.focus(); codeRef.current?.select(); });
  };

  const sendCode = (e?: FormEvent) => {
    e?.preventDefault();
    const addr = email.trim();
    if (!addr) { setFieldError({ field: 'email', text: t.emailEmpty }); emailRef.current?.focus(); return; }
    if (!isEmail(addr)) { setFieldError({ field: 'email', text: t.emailFormat }); emailRef.current?.focus(); return; }
    setFieldError(null);
    void run(async () => {
      try {
        const r = await client!.start(addr, lang);
        setMinutes(r.expiresInMinutes); setCode(''); setResendAt(Date.now() + cooldownSeconds * 1000); setNow(Date.now());
        setStatus(t.codeSent(addr)); savePending(addr, r.expiresInMinutes);
        if (step === 'code') codeRef.current?.focus(); else setStep('code');
      } catch (err) {
        const text = message(err, 'start');
        if (step === 'email' && err instanceof AccountsError && err.status !== 0) { setFieldError({ field: 'email', text }); emailRef.current?.focus(); } else setError(text);
      }
    });
  };
  const signIn = (e: FormEvent) => {
    e.preventDefault();
    const c = normalizeCode(code), problem = codeProblem(c);
    if (problem) {
      codeFieldError(problem.kind === 'empty' ? t.codeEmpty : problem.kind === 'letters' ? t.codeLetters : t.codeLength(problem.n));
      return;
    }
    setFieldError(null);
    void run(async () => {
      try { after(await client!.verifyCode(email.trim(), c), { kind: 'code', code: c }); } catch (err) {
        if (err instanceof AccountsError && ['code-wrong', 'code-expired', 'code-locked', 'rate-limit'].includes(err.code)) codeFieldError(message(err, 'verify'));
        else setError(message(err, 'verify'));
      }
    });
  };
  const createAccount = (e: FormEvent) => {
    e.preventDefault();
    if (!age) { setFieldError({ field: 'age', text: t.ageMissing }); ageRef.current?.focus(); return; }
    if (!terms) { setFieldError({ field: 'terms', text: t.termsMissing }); termsRef.current?.focus(); return; }
    if (!proof) return;
    setFieldError(null);
    void run(async () => {
      try {
        const r = proof.kind === 'code' ? await client!.verifyCode(email.trim(), proof.code, true, true) : await client!.verifyToken(proof.token, true, true);
        if (!r.account) { setError(t.other); return; }
        onDone(r.account, r.created);
      } catch (err) {
        if (err instanceof AccountsError && (err.code === 'code-expired' || err.code === 'code-locked')) {
          // the 15 minutes ran out on this screen: back to the code, where a new one can be sent
          setStep(proof.kind === 'code' ? 'code' : 'email');
          if (proof.kind === 'code') codeFieldError(message(err, 'verify')); else setError(t.linkExpired);
        } else setError(message(err, 'verify'));
      }
    });
  };
  const otherEmail = () => { setStep('email'); setFieldError(null); setError(''); setCode(''); };

  const titles: Record<Step, string> = { email: t.s1Title, code: t.s2Title, age: t.s3Title, under16: t.under16Title, link: t.linkTitle };
  const err = (field: 'email' | 'code' | 'age' | 'terms') => (fieldError?.field === field ? fieldError.text : '');
  const errId = (field: string) => `${id}-${field}-err`;
  const left = Math.max(0, Math.ceil((resendAt - now) / 1000));

  return (
    <dialog ref={dialog} className="od-acc od-acc-dialog" aria-labelledby={`${id}-h`} aria-busy={busy} onCancel={onCancel} onClose={onClose}>
      <div className="od-acc-head">
        <h2 id={`${id}-h`} ref={head} tabIndex={-1}>{titles[step]}</h2>
        <button type="button" className="od-acc-x" aria-label={t.closeSignIn} onClick={close}>×</button>
      </div>
      <div role="status" aria-live="polite" className="od-acc-hidden">{status}</div>
      {error && <p role="alert" className="od-acc-error">{error}</p>}

      {!client && <p>{t.notConfigured}</p>}

      {client && step === 'link' && <p>{t.linkBusy}</p>}

      {client && step === 'email' && (
        <>
          <p className="od-acc-sub">{t.s1Line}</p>
          <form onSubmit={sendCode} noValidate>
            <label htmlFor={`${id}-email`}>{t.email}</label>
            {err('email') && <p id={errId('email')} role="alert" className="od-acc-error">{err('email')}</p>}
            <input id={`${id}-email`} ref={emailRef} type="email" name="email" autoComplete="email" inputMode="email" spellCheck={false}
              autoCapitalize="none" autoCorrect="off" enterKeyHint="send" maxLength={254} required value={email}
              onChange={(e) => setEmail(e.target.value)} aria-invalid={!!err('email')} aria-describedby={err('email') ? errId('email') : undefined} />
            <button type="submit" className="od-acc-primary" disabled={busy}>{t.send}</button>
          </form>
          <p className="od-acc-fine">{t.privacyLine} <a href={t.privacyHref} target="_blank" rel="noopener">{t.privacyLink}</a></p>
          {extra}
        </>
      )}

      {client && step === 'code' && (
        <>
          <p id={`${id}-instr`}>{t.s2Instruction(email.trim(), minutes)}</p>
          <form onSubmit={signIn} noValidate>
            <label htmlFor={`${id}-code`}>{t.code}</label>
            {err('code') && <p id={errId('code')} role="alert" className="od-acc-error">{err('code')}</p>}
            {/* no maxLength: a pasted "123 456" is 7 characters and must reach onChange whole (F-1) */}
            <input id={`${id}-code`} ref={codeRef} className="od-acc-code" type="text" name="one-time-code" inputMode="numeric" autoComplete="one-time-code"
              pattern="[0-9]*" enterKeyHint="go" spellCheck={false} required value={code} onChange={(e) => setCode(normalizeCode(e.target.value))}
              aria-invalid={!!err('code')} aria-describedby={`${id}-instr${err('code') ? ` ${errId('code')}` : ''}`} />
            <button type="submit" className="od-acc-primary" disabled={busy}>{t.signIn}</button>
          </form>
          <div className="od-acc-links">
            {left > 0
              ? <p className="od-acc-wait">{t.resendIn(left)}</p>
              : <button type="button" className="od-acc-link" onClick={() => sendCode()} disabled={busy}>{t.resend}</button>}
            <button type="button" className="od-acc-link" onClick={otherEmail}>{t.otherEmail}</button>
          </div>
          <p className="od-acc-fine">{t.notThere}</p>
        </>
      )}

      {client && step === 'age' && (
        <form onSubmit={createAccount} noValidate>
          <p id={`${id}-ageline`}>{t.ageLine}</p>
          {err('age') && <p id={errId('age')} role="alert" className="od-acc-error">{err('age')}</p>}
          <div className="od-acc-check">
            <input id={`${id}-age`} ref={ageRef} type="checkbox" checked={age} onChange={(e) => setAge(e.target.checked)}
              aria-invalid={!!err('age')} aria-describedby={`${id}-ageline${err('age') ? ` ${errId('age')}` : ''}`} />
            <label htmlFor={`${id}-age`}>{t.ageBox}</label>
          </div>
          <p id={`${id}-termsline`}>{t.termsLine}</p>
          {err('terms') && <p id={errId('terms')} role="alert" className="od-acc-error">{err('terms')}</p>}
          <div className="od-acc-check">
            <input id={`${id}-terms`} ref={termsRef} type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)}
              aria-invalid={!!err('terms')} aria-describedby={`${id}-termsline${err('terms') ? ` ${errId('terms')}` : ''}`} />
            <label htmlFor={`${id}-terms`}>{t.termsBox}</label>
          </div>
          <p className="od-acc-fine"><a href={t.termsHref} target="_blank" rel="noopener">{t.termsLink}</a> · <a href={t.privacyHref} target="_blank" rel="noopener">{t.privacyLinkS3}</a></p>
          <button type="submit" className="od-acc-primary" disabled={busy}>{t.create}</button>
          <div className="od-acc-links">
            <button type="button" className="od-acc-link" onClick={() => { setFieldError(null); setError(''); setStep('under16'); }}>{t.under16}</button>
          </div>
        </form>
      )}

      {client && step === 'under16' && (
        <>
          <p>{t.under16Text}</p>
          <button ref={backRef} type="button" className="od-acc-primary" onClick={close}>{t.backToMap}</button>
        </>
      )}
    </dialog>
  );
}
