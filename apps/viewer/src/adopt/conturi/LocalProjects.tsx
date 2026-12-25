// "Projects in this browser": its own screen in the account menu, for anyone, outside the sign-in. Saving in the
// browser needs no account (C-15); the list opens, downloads and deletes (twice, to confirm). The line that says
// they live only on this device is shown once at the top; the browser's "may clear" answer only when it refused to
// keep the storage; the "download a copy" note only after the very first save, until dismissed. LocalProjectsBody is
// the content (also shown by the account panel when accounts are off); LocalProjectsPanel is the side panel: not
// modal on a desktop (the map stays usable), the whole screen on a phone.
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { fileName, type OdProjectLike } from './core';
import { FLOW_STRINGS } from './flowStrings';
import { askPersist, defaultStore, dismissReminder, reminderDismissed, type LocalProject, type LocalStore } from './local';
import { useYieldToFocus } from './yield';
import './account.css';

export interface LocalProjectsProps {
  lang: 'en' | 'ro';
  currentProject: (title: string) => OdProjectLike;
  onOpen: (p: OdProjectLike) => 'ok' | 'other-place';
  local?: LocalStore;
  persist?: () => Promise<boolean | null>;
  /** "Sign in to keep them on other devices", when accounts are on and nobody is signed in. */
  onSignIn?: () => void;
  /** Told after every change (the host's banner counts them). */
  onChange?: (n: number) => void;
}

function saveFile(name: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function LocalProjectsBody({ lang, currentProject, onOpen, local: localIn, persist = askPersist, onSignIn, onChange }: LocalProjectsProps) {
  const t = FLOW_STRINGS[lang].local, id = useId();
  const local = useMemo(() => localIn ?? defaultStore(), [localIn]);
  const [rows, setRows] = useState<LocalProject[] | null>(null);
  const [title, setTitle] = useState('');
  const [persisted, setPersisted] = useState<boolean | null | undefined>(undefined);
  const [note, setNote] = useState<LocalProject | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = async () => { let r: LocalProject[] = []; try { r = await local.list(); } catch { r = []; } setRows(r); onChange?.(r.length); return r; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void refresh(); }, [local]);

  const save = (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setStatus('');
    void (async () => {
      try {
        const first = (rows ?? []).length === 0;
        const lp = await local.put(currentProject(title));
        setTitle(''); await refresh(); setStatus(t.saved);
        if (persisted === undefined) setPersisted(await persist());
        if (first && !reminderDismissed()) setNote(lp);
      } finally { setBusy(false); }
    })();
  };
  const download = (lp: LocalProject) => saveFile(fileName(lp.title), JSON.stringify(lp.project, null, 2));
  const open = (lp: LocalProject) => setStatus(onOpen(lp.project) === 'ok' ? t.opened(lp.title) : t.otherPlace(lp.place));
  const remove = (lp: LocalProject) => {
    if (confirm !== lp.id) { setConfirm(lp.id); return; }
    void (async () => { await local.remove(lp.id); setConfirm(null); await refresh(); setStatus(t.deleted(lp.title)); })();
  };
  const date = (iso: string) => iso.slice(0, 16).replace('T', ' ');

  return (
    <>
      <div role="status" aria-live="polite" className="od-acc-hidden">{status}</div>
      <p className="od-acc-sub" id={`${id}-line`}>{t.line}</p>
      {persisted === false && <p className="od-acc-error">{t.persistNo}</p>}
      {note && (
        <div role="note" className="od-acc-banner">
          <p>{t.firstNote}</p>
          <div className="od-acc-row">
            <button type="button" className="od-acc-btn" aria-label={t.downloadFor(note.title)} onClick={() => download(note)}>{t.download}</button>
            <button type="button" className="od-acc-btn" onClick={() => { dismissReminder(); setNote(null); }}>{t.dismiss}</button>
          </div>
        </div>
      )}
      <form onSubmit={save}>
        <label htmlFor={`${id}-title`}>{t.titleLabel}</label>
        <input id={`${id}-title`} type="text" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
        <button type="submit" className="od-acc-primary" disabled={busy}>{t.save}</button>
      </form>
      {rows && rows.length === 0 && <p style={{ marginTop: 12 }}>{t.none}</p>}
      {rows && rows.length > 0 && (
        <>
          <p style={{ margin: '12px 0 6px', fontWeight: 600 }} id={`${id}-count`}>{t.count(rows.length)}</p>
          <ul className="od-acc-list" aria-labelledby={`${id}-count`} aria-describedby={`${id}-line`}>
            {rows.map((lp) => (
              <li key={lp.id} className="od-acc-card">
                <div style={{ fontWeight: 600 }}>{lp.title}</div>
                <div className="od-acc-sub" style={{ fontSize: 14 }}>{lp.place} · {date(lp.savedAt)}</div>
                <div className="od-acc-row">
                  <button type="button" className="od-acc-btn" aria-label={t.openFor(lp.title)} onClick={() => open(lp)}>{t.open}</button>
                  <button type="button" className="od-acc-btn" aria-label={t.downloadFor(lp.title)} onClick={() => download(lp)}>{t.download}</button>
                  <button type="button" className="od-acc-btn" aria-label={confirm === lp.id ? t.confirmDelFor(lp.title) : t.delFor(lp.title)} onClick={() => remove(lp)}>
                    {confirm === lp.id ? t.confirmDel : t.del}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {onSignIn && <div className="od-acc-links"><button type="button" className="od-acc-link" onClick={onSignIn}>{t.signIn}</button></div>}
    </>
  );
}

export default function LocalProjectsPanel(props: LocalProjectsProps & { onClose: () => void }) {
  const t = FLOW_STRINGS[props.lang].local, id = useId();
  const ref = useRef<HTMLElement>(null), head = useRef<HTMLHeadingElement>(null);
  const yielding = useYieldToFocus(ref);
  useEffect(() => { head.current?.focus(); }, []);
  const onKey = (e: React.KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); props.onClose(); } };
  return (
    <section ref={ref} role="dialog" aria-modal="false" aria-labelledby={`${id}-h`} onKeyDown={onKey} className={`od-acc od-acc-panel${yielding ? ' is-yielding' : ''}`}>
      <div className="od-acc-head">
        <h2 id={`${id}-h`} ref={head} tabIndex={-1}>{t.title}</h2>
        <button type="button" className="od-acc-x" aria-label={t.close} onClick={props.onClose}>×</button>
      </div>
      <LocalProjectsBody {...props} />
    </section>
  );
}
