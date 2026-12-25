// The account panel: not modal on a desktop, the whole screen on a phone (account.css); it steps aside when the focus
// goes to something it covers (WCAG 2.4.11). Signing in is the sign-in dialog's; signed out, this panel only offers
// it. Signed in: the projects saved in the account (open, download, sharing and license, move to the trash), the trash
// (restore, delete for good), the address of a shared page with "Copy link" (link / public), save the current view,
// add a project file, download all my data, sign out (here or everywhere), delete the account. The projects kept in
// this browser have their own screen (LocalProjects.tsx); here, a banner offers to move them into the account and does
// not block anything. Every control is a real one, every message is announced (status / alert), focus moves to the
// next step's field, nothing depends on color alone, targets are 44 px.
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { AccountsError, AUTHOR_STATES, DEFAULT_LICENSE, fileName, LICENSES, parseProjectFile, sharedUrl, type Account, type AccountsClient, type AuthorState, type DeletionPreview, type EmailLink, type License, type OdProjectLike, type ProjectMeta } from './core';
import { FLOW_STRINGS } from './flowStrings';
import { LocalProjectsBody } from './LocalProjects';
import { askPersist, defaultStore, type LocalProject, type LocalStore } from './local';
import SecurityPanel from './SecurityPanel';
import SignIn from './SignIn';
import { STRINGS } from './strings';
import { useYieldToFocus } from './yield';
import './account.css';

type Lang = 'en' | 'ro';
/** The part of the panel the topbar menu asked for: the projects, "Your data", or the move of the browser's projects. */
export type PanelSection = 'projects' | 'data' | 'move';
export interface AccountPanelProps {
  client: AccountsClient | null;
  lang: Lang;
  /** The project of the current view (place, view, theme, layers), built by the host. */
  currentProject: (title: string) => OdProjectLike;
  /** Shows a project on the map; 'other-place' when it is for another place than the map's. */
  onOpen: (p: OdProjectLike) => 'ok' | 'other-place';
  /** A sign-in link's token from the address (#od-signin=...), used once. */
  linkToken: string | null;
  onLinkTokenUsed: () => void;
  /** A link from a mail of the password sign-in (#od-confirm, #od-reset, #od-email): opens the sign-in dialog with it. */
  emailLink?: EmailLink | null;
  onClose: () => void;
  /** The projects kept in this browser (IndexedDB by default). */
  local?: LocalStore;
  /** Asks the browser to keep its storage (navigator.storage.persist by default). */
  persist?: () => Promise<boolean | null>;
  /** Seconds before "Send a new code" works again in the sign-in dialog (the service limits codes per email). */
  cooldownSeconds?: number;
  /** The part of the account menu to move the focus to (the topbar menu's "My projects" / "Your data"). */
  section?: PanelSection | null;
  /** Told whenever the account is known or changes (the topbar button follows it). */
  onAccountChange?: (a: Account | null) => void;
  /** The app's address the shared links start from (this page's origin and path by default). */
  shareBase?: string;
  /** Shown under the sign-in dialog's email step (organization sign-in, OrgPanel.tsx), and here while signed out. */
  signedOutExtra?: ReactNode;
  /** Shown in the account menu before "Your data" (the organizations, OrgPanel.tsx). */
  signedInExtra?: ReactNode;
}

// The app's tokens (account.css): text on the base surface keeps 4.5:1 in every theme, dark and light; danger is a
// graphic token (3:1), so it marks borders and bars, never the text alone.
const INK = 'var(--acc-ink)', BORDER = 'var(--acc-line)', ACCENT = 'var(--acc-ink)', DANGER = 'var(--acc-danger)', BG = 'var(--acc-bg)', NOTE = 'var(--acc-raised)';
const target: CSSProperties = { minHeight: 44, minWidth: 44, boxSizing: 'border-box', font: 'inherit', color: INK };
const btn: CSSProperties = { ...target, border: `2px solid ${BORDER}`, borderRadius: 6, background: BG, padding: '0 12px', cursor: 'pointer' };
const primary: CSSProperties = { ...btn, background: ACCENT, borderColor: ACCENT, color: BG, fontWeight: 600 };
const danger: CSSProperties = { ...btn, borderColor: DANGER, borderLeftWidth: 6, fontWeight: 600 };
const dangerOn: CSSProperties = { ...danger, background: NOTE, borderWidth: 3, borderLeftWidth: 6 };
const field: CSSProperties = { ...target, border: `2px solid ${BORDER}`, borderRadius: 6, background: NOTE, padding: '0 8px', width: '100%', fontSize: 16 };
const row: CSSProperties = { display: 'flex', gap: 8, flexWrap: 'wrap', margin: '8px 0' };
const card: CSSProperties = { border: `1px solid ${BORDER}`, borderRadius: 6, padding: 8 };
const note: CSSProperties = { background: NOTE, border: `1px solid ${BORDER}`, borderRadius: 6, padding: 8, margin: '6px 0' };
const h3: CSSProperties = { fontSize: 15, margin: '16px 0 4px' };
const summary: CSSProperties = { ...target, display: 'flex', alignItems: 'center', cursor: 'pointer', fontWeight: 600 };
const list: CSSProperties = { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 };

function save(name: string, mime: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export default function AccountPanel({ client, lang, currentProject, onOpen, linkToken, onLinkTokenUsed, emailLink = null, onClose, local: localIn, persist = askPersist, cooldownSeconds = 60, section = null, onAccountChange, shareBase, signedOutExtra, signedInExtra }: AccountPanelProps) {
  const t = STRINGS[lang], f = FLOW_STRINGS[lang], id = useId();
  const local = useMemo(() => localIn ?? defaultStore(), [localIn]);
  const [account, setAccount] = useState<Account | null | undefined>(undefined); // undefined = still checking
  const [signingIn, setSigningIn] = useState<{ token: string | null; link?: EmailLink | null } | null>(null);
  const [moveOpen, setMoveOpen] = useState(section === 'move');
  const [moveLater, setMoveLater] = useState(false);
  const [projects, setProjects] = useState<{ list: ProjectMeta[]; max: number } | null>(null);
  const [trash, setTrash] = useState<{ list: ProjectMeta[]; days: number } | null>(null);
  const [locals, setLocals] = useState<LocalProject[]>([]);
  const [moveOff, setMoveOff] = useState<Set<string>>(new Set());
  const [title, setTitle] = useState('');
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [confirmEmail, setConfirmEmail] = useState('');
  const [preview, setPreview] = useState<DeletionPreview | null | undefined>(undefined);
  const [sharing, setSharing] = useState<Record<string, { state: AuthorState; license: License | '' }>>({});
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const panelRef = useRef<HTMLElement>(null), signInRef = useRef<HTMLButtonElement>(null), moveRef = useRef<HTMLLegendElement>(null);
  const headRef = useRef<HTMLHeadingElement>(null), projectsRef = useRef<HTMLHeadingElement>(null), dataRef = useRef<HTMLHeadingElement>(null);
  const readOnly = !!account?.readOnly;
  const yielding = useYieldToFocus(panelRef);
  const publicOn = account?.entitlements.publicEnabled !== false; // an older service has no gate

  const say = (e: unknown) => {
    if (e instanceof AccountsError) {
      if (e.code === 'not-signed-in') setAccount(null);
      const m = t.errors[e.code as keyof typeof t.errors];
      setError(typeof m === 'function' ? m(e.retryAfter) : (m ?? (e.status === 0 ? t.errors.network : t.errors.other)));
    } else setError(t.errors.other);
  };
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError(''); setStatus('');
    try { await fn(); } catch (e) { say(e); } finally { setBusy(false); }
  };
  const refresh = async () => {
    if (!client) return;
    const [r, tr] = await Promise.all([client.listProjects(), client.listTrash()]);
    setProjects({ list: r.projects, max: r.max }); setTrash({ list: tr.projects, days: tr.days });
  };
  const refreshLocal = async () => { try { setLocals(await local.list()); } catch { setLocals([]); } };

  useEffect(() => {
    void refreshLocal();
    if (!client) return;
    let alive = true;
    (async () => {
      try {
        if (linkToken || emailLink) {
          // the link from the email goes through the sign-in dialog
          if (alive) { setAccount(null); setSigningIn({ token: linkToken, link: emailLink }); }
        } else {
          const a = await client.me();
          if (alive) setAccount(a);
        }
      } catch (e) { if (alive) { setAccount(null); say(e); } }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client]);
  useEffect(() => { if (account) refresh().catch(say); else { setProjects(null); setTrash(null); } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [account?.id]);
  useEffect(() => { if (account !== undefined) onAccountChange?.(account); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [account]);
  // the focus on opening: the part the topbar menu asked for, else the panel's title
  useEffect(() => {
    if (account === undefined) return;
    if (account === null) { if (!signingIn) signInRef.current?.focus(); return; }
    if (section === 'move') return; // the move form takes it when the list of the browser's projects is known
    (section === 'projects' ? projectsRef : section === 'data' ? dataRef : headRef).current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account === undefined, account?.id, section]);
  const hasLocals = locals.length > 0;
  useEffect(() => { if (moveOpen && hasLocals) moveRef.current?.focus(); }, [moveOpen, hasLocals]);

  const signedIn = (a: Account, created: boolean, note?: string) => {
    setSigningIn(null); setAccount(a);
    setStatus(note ?? (created ? f.ready : f.signedInAs(a.email)));
    requestAnimationFrame(() => headRef.current?.focus());
  };
  const saveView = (e: FormEvent) => {
    e.preventDefault();
    run(async () => { const m = await client!.createProject(currentProject(title)); setTitle(''); await refresh(); setStatus(t.saved(m.title)); });
  };
  const addFile = (file: File | undefined) => {
    if (!file) return;
    run(async () => {
      const parsed = parseProjectFile(await file.text());
      if (!parsed.ok) { setError(parsed.message ?? t.badFile[parsed.reason]); return; }
      const m = await client!.createProject(parsed.project); await refresh(); setStatus(t.saved(m.title));
    });
  };
  const show = (p: OdProjectLike, title: string) => setStatus(onOpen(p) === 'ok' ? t.opened(title) : t.otherPlace(p.place));
  const open = (p: ProjectMeta) => run(async () => { const { project } = await client!.openProject(p.id); show(project, p.title); });
  const download = (p: ProjectMeta) => run(async () => {
    const { project } = await client!.openProject(p.id);
    save(fileName(p.title), 'application/json', JSON.stringify(project, null, 2));
  });
  const toTrash = (p: ProjectMeta) => run(async () => { await client!.deleteProject(p.id); await refresh(); setStatus(t.trashed(p.title)); });
  /** For good: a project in the trash, or a blocked one. Asks twice. */
  const purge = (p: ProjectMeta) => {
    if (confirmDel !== p.id) { setConfirmDel(p.id); return; }
    run(async () => { await client!.deleteProject(p.id); setConfirmDel(null); await refresh(); setStatus(t.purged(p.title)); });
  };
  const restore = (p: ProjectMeta) => run(async () => { await client!.restoreProject(p.id); await refresh(); setStatus(t.restored(p.title)); });
  const shareOf = (p: ProjectMeta) => sharing[p.id] ?? { state: (p.state && p.state !== 'blocked' && p.state !== 'deleted' ? p.state : 'draft') as AuthorState, license: (p.license ?? '') as License | '' };
  const setShare = (p: ProjectMeta, patch: Partial<{ state: AuthorState; license: License | '' }>) => {
    const cur = shareOf(p), next = { ...cur, ...patch };
    if (patch.state && patch.state !== 'draft' && !next.license) next.license = DEFAULT_LICENSE;
    setSharing((s) => ({ ...s, [p.id]: next }));
  };
  const applyShare = (e: FormEvent, p: ProjectMeta) => {
    e.preventDefault();
    const s = shareOf(p);
    run(async () => {
      const m = await client!.setState(p.id, s.state, s.license || null);
      setSharing((x) => { const { [p.id]: _drop, ...rest } = x; return rest; });
      await refresh(); setStatus(t.applied(m.title, t.stateShort[m.state ?? 'draft']));
    });
  };
  /** "Copy link": the clipboard API, else the selected address and execCommand('copy'), else the address selected for
   *  the person to copy, with the reason announced. The confirmation goes to the status line (a live region). */
  const linkOf = (p: ProjectMeta) => sharedUrl(p.id, shareBase ?? `${location.origin}${location.pathname}`);
  const copyLink = async (p: ProjectMeta) => {
    const url = linkOf(p), input = document.getElementById(`${id}-url-${p.id}`) as HTMLInputElement | null;
    let ok = false;
    try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(url); ok = true; } } catch { ok = false; }
    if (!ok && input) { try { input.focus(); input.select(); ok = typeof document.execCommand === 'function' && document.execCommand('copy'); } catch { ok = false; } }
    setError(''); setStatus('');
    if (ok) requestAnimationFrame(() => setStatus(t.copied(p.title)));
    else { setError(t.copyFailed); input?.focus(); input?.select(); }
  };
  const exportAll = () => run(async () => {
    const doc = await client!.exportAccount();
    save(`oras-deschis-account-${new Date().toISOString().slice(0, 10)}.json`, 'application/json', JSON.stringify(doc, null, 2));
    setStatus(t.exported);
  });
  const signOut = (all: boolean) => run(async () => {
    await (all ? client!.logoutAll() : client!.logout()); setAccount(null); setStatus(t.signedOut);
    requestAnimationFrame(() => signInRef.current?.focus());
  });
  const loadPreview = (openNow: boolean) => {
    if (!openNow) return;
    setPreview(undefined);
    client!.deletionPreview().then(setPreview, (e) => { setPreview(null); say(e); });
  };
  const deleteAccount = (e: FormEvent) => {
    e.preventDefault();
    run(async () => { await client!.deleteAccount(confirmEmail.trim(), lang); setAccount(null); setConfirmEmail(''); setPreview(undefined); setStatus(t.deletedAccount); });
  };

  // ---- the projects in this browser, moved into the account on demand ----
  const moveLocal = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      let ok = 0, bad = 0;
      for (const lp of locals.filter((l) => !moveOff.has(l.id))) {
        try { await client!.createProject(lp.project); } catch (err) {
          if (err instanceof AccountsError && err.code === 'not-signed-in') throw err;
          bad++; continue;
        }
        await local.remove(lp.id); ok++; // the local copy goes only after the server said 201
      }
      await refreshLocal(); await refresh();
      setStatus([ok ? t.moved(ok) : '', bad ? t.moveFailed(bad) : ''].filter(Boolean).join(' '));
    });
  };

  const onKey = (e: React.KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
  const date = (iso: string) => iso.slice(0, 16).replace('T', ' ');
  const word = (en: string, ro: string) => (lang === 'ro' ? ro : en);

  return (
    <section ref={panelRef} role="dialog" aria-modal="false" aria-labelledby={`${id}-h`} aria-busy={busy} onKeyDown={onKey}
      className={`od-acc od-acc-panel${yielding ? ' is-yielding' : ''}`}>
      <div className="od-acc-head">
        <h2 id={`${id}-h`} ref={headRef} tabIndex={-1}>{account ? t.myProjects : client ? f.s1Title : f.local.title}</h2>
        <button type="button" onClick={onClose} aria-label={t.close} className="od-acc-x">×</button>
      </div>
      {account && <p className="od-acc-sub" style={{ margin: 0 }}>{t.signedInAs(account.email)}</p>}
      <div role="status" aria-live="polite" style={{ minHeight: 20, margin: '4px 0' }}>{status}</div>
      {error && <p role="alert" id={`${id}-err`} className="od-acc-error">{error}</p>}

      {!client && <><p>{t.notConfigured}</p><LocalProjectsBody lang={lang} currentProject={currentProject} onOpen={onOpen} local={local} persist={persist} /></>}
      {client && account === undefined && <p>{t.loading}</p>}

      {client && account === null && (
        <>
          <p>{f.s1Line}</p>
          <button ref={signInRef} type="button" className="od-acc-primary" aria-haspopup="dialog" onClick={() => setSigningIn({ token: null })}>{f.s1Title}</button>
          {signedOutExtra}
          {signingIn && (
            <SignIn client={client} lang={lang} linkToken={signingIn.token} onLinkTokenUsed={onLinkTokenUsed} emailLink={signingIn.link} onEmailLinkUsed={onLinkTokenUsed} cooldownSeconds={cooldownSeconds}
              extra={signedOutExtra} onDone={signedIn} onClose={() => { setSigningIn(null); requestAnimationFrame(() => signInRef.current?.focus()); }} />
          )}
        </>
      )}

      {client && account && (
        <>
          <p style={{ margin: '0 0 8px' }}>{t.roles[account.role]}</p>
          {readOnly && <p style={{ ...note, fontWeight: 600 }}>{t.readOnly(date(account.readOnlyFrom ?? account.paidUntil ?? ''))}</p>}

          {/* The offer to move the browser's projects only when the panel opens for it or on its own; on "My projects" / "Your data" it read as the "Projects in this browser" panel still lying over the new one */}
          {locals.length > 0 && !moveOpen && !moveLater && (section === null || section === 'move') && (
            <section className="od-acc-banner" aria-label={f.bannerRegion}>
              <p>{f.banner(locals.length)}</p>
              <div style={row}>
                <button type="button" style={btn} onClick={() => setMoveOpen(true)}>{f.choose}</button>
                <button type="button" style={btn} onClick={() => { setMoveLater(true); headRef.current?.focus(); }}>{f.notNow}</button>
              </div>
            </section>
          )}
          {locals.length > 0 && moveOpen && (
            <form onSubmit={moveLocal} style={note}>
              <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
                <legend ref={moveRef} tabIndex={-1} style={{ fontWeight: 600, padding: 0 }}>{t.moveTitle}</legend>
                <p id={`${id}-mh`} style={{ margin: '2px 0 6px', fontSize: 14 }}>{t.moveHelp}</p>
                {locals.map((lp) => (
                  <div key={lp.id} style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44 }}>
                    <input id={`${id}-mv-${lp.id}`} type="checkbox" checked={!moveOff.has(lp.id)} aria-describedby={`${id}-mh`} style={{ width: 24, height: 24, margin: 0 }}
                      onChange={(e) => setMoveOff((s) => { const n = new Set(s); if (e.target.checked) n.delete(lp.id); else n.add(lp.id); return n; })} />
                    <label htmlFor={`${id}-mv-${lp.id}`} style={{ fontWeight: 400, margin: 0 }}>{lp.title} ({lp.place})</label>
                  </div>
                ))}
              </fieldset>
              {readOnly && <p id={`${id}-mro`} style={{ margin: '4px 0', fontSize: 14 }}>{t.errors['read-only']}</p>}
              <div style={row}><button type="submit" style={primary} disabled={busy || readOnly || locals.every((l) => moveOff.has(l.id))} aria-describedby={readOnly ? `${id}-mro` : undefined}>{f.move}</button></div>
            </form>
          )}

          <h3 ref={projectsRef} tabIndex={-1} style={{ ...h3, marginTop: 12 }}>{t.projects}</h3>
          {projects && <p style={{ margin: '0 0 6px', fontSize: 14 }}>{t.count(projects.list.length, projects.max)}</p>}
          {projects && projects.list.length === 0 && <p>{t.noProjects}</p>}
          {projects && projects.list.length > 0 && (
            <ul aria-label={t.projects} style={list}>
              {projects.list.map((p) => {
                const blocked = p.state === 'blocked', s = shareOf(p);
                return (
                  <li key={p.id} style={card}>
                    <div style={{ fontWeight: 600 }}>{p.title}</div>
                    <div style={{ fontSize: 14 }}>{p.place} · {t.updated(date(p.updatedAt))}</div>
                    <div style={{ fontSize: 14 }}>{t.stateShort[p.state ?? 'draft']}{p.license ? ` · ${t.licenses[p.license]}` : ''}</div>
                    {blocked && <p className="od-acc-error">{t.blockedNote(p.blockedReason ?? '')}</p>}
                    <div style={row}>
                      <button type="button" style={btn} aria-label={t.open(p.title)} onClick={() => open(p)} disabled={busy}>{word('Open', 'Deschide')}</button>
                      <button type="button" style={btn} aria-label={t.download(p.title)} onClick={() => download(p)} disabled={busy}>{word('Download', 'Descarcă')}</button>
                      {blocked ? (
                        <button type="button" style={confirmDel === p.id ? dangerOn : danger} aria-label={confirmDel === p.id ? t.confirmPurge(p.title) : t.purge(p.title)}
                          onClick={() => purge(p)} disabled={busy}>{confirmDel === p.id ? word('Confirm delete', 'Confirmă ștergerea') : word('Delete', 'Șterge')}</button>
                      ) : (
                        <button type="button" style={danger} aria-label={`${t.toTrash}: ${p.title}`} onClick={() => toTrash(p)} disabled={busy}>{t.toTrash}</button>
                      )}
                    </div>
                    {(p.state === 'link' || p.state === 'public') && (
                      <div style={{ ...row, alignItems: 'center' }}>
                        <input id={`${id}-url-${p.id}`} type="text" readOnly value={linkOf(p)} aria-label={t.linkFor(p.title)} onFocus={(e) => e.currentTarget.select()}
                          style={{ ...field, flex: '1 1 200px', width: 'auto', fontSize: 14 }} />
                        <button type="button" style={btn} aria-label={t.copyLinkFor(p.title)} onClick={() => { void copyLink(p); }}>{t.copyLink}</button>
                      </div>
                    )}
                    {!blocked && (
                      <details>
                        <summary style={summary} aria-label={t.sharingFor(p.title)}>{t.sharing}</summary>
                        <form onSubmit={(e) => applyShare(e, p)}>
                          <label htmlFor={`${id}-st-${p.id}`} style={{ display: 'block', fontWeight: 600 }}>{t.stateLabel}</label>
                          <select id={`${id}-st-${p.id}`} value={s.state} onChange={(e) => setShare(p, { state: e.target.value as AuthorState })} aria-describedby={publicOn ? undefined : `${id}-po-${p.id}`} style={field}>
                            {AUTHOR_STATES.map((st) => {
                              const off = st === 'public' && !publicOn && s.state !== 'public'; // No public page before the report channel exists
                              return <option key={st} value={st} disabled={off}>{off ? `${t.states[st]} (${t.publicSoon})` : t.states[st]}</option>;
                            })}
                          </select>
                          {!publicOn && <p id={`${id}-po-${p.id}`} style={{ margin: '2px 0', fontSize: 13 }}>{t.publicOff}</p>}
                          <label htmlFor={`${id}-li-${p.id}`} style={{ display: 'block', fontWeight: 600, marginTop: 6 }}>{t.licenseLabel}</label>
                          <select id={`${id}-li-${p.id}`} value={s.license} onChange={(e) => setShare(p, { license: e.target.value as License | '' })} aria-describedby={`${id}-lh-${p.id}`} style={field}>
                            {s.license === '' && <option value="">{t.noLicense}</option>}
                            {LICENSES.map((l) => <option key={l} value={l}>{t.licenses[l]}</option>)}
                          </select>
                          <p id={`${id}-lh-${p.id}`} style={{ margin: '2px 0', fontSize: 14 }}>{t.licenseHelp}</p>
                          <div style={row}><button type="submit" style={primary} disabled={busy}>{t.apply}</button></div>
                        </form>
                      </details>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <form onSubmit={saveView} style={{ marginTop: 8 }}>
            <label htmlFor={`${id}-title`} style={{ display: 'block', fontWeight: 600 }}>{t.saveTitle}</label>
            <input id={`${id}-title`} type="text" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} disabled={readOnly} style={field} />
            <div style={row}><button type="submit" style={primary} disabled={busy || readOnly}>{t.saveView}</button></div>
          </form>
          <label htmlFor={`${id}-file`} style={{ display: 'block', fontWeight: 600 }}>{t.addFile}</label>
          <input id={`${id}-file`} type="file" accept=".json,.od.json,application/json" disabled={readOnly} onChange={(e) => { addFile(e.target.files?.[0]); e.target.value = ''; }} style={{ ...target, width: '100%' }} />

          <details style={{ marginTop: 8 }}>
            <summary style={summary}>{t.trash(trash?.list.length ?? 0)}</summary>
            {trash && <p style={{ margin: '4px 0', fontSize: 14 }}>{t.trashHelp(trash.days)}</p>}
            {trash && trash.list.length === 0 && <p>{t.trashEmpty}</p>}
            {trash && trash.list.length > 0 && (
              <ul aria-label={t.trash(trash.list.length)} style={list}>
                {trash.list.map((p) => (
                  <li key={p.id} style={card}>
                    <div style={{ fontWeight: 600 }}>{p.title}</div>
                    <div style={{ fontSize: 14 }}>{t.purgeOn(date(p.purgeAt ?? ''))}</div>
                    <div style={row}>
                      <button type="button" style={btn} aria-label={t.restore(p.title)} onClick={() => restore(p)} disabled={busy || readOnly}>{word('Restore', 'Recuperează')}</button>
                      <button type="button" style={confirmDel === p.id ? dangerOn : danger} aria-label={confirmDel === p.id ? t.confirmPurge(p.title) : t.purge(p.title)}
                        onClick={() => purge(p)} disabled={busy}>{confirmDel === p.id ? word('Confirm delete forever', 'Confirmă ștergerea definitivă') : word('Delete forever', 'Șterge definitiv')}</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </details>

          <SecurityPanel client={client} lang={lang} account={account} onAccount={setAccount} />
          {signedInExtra}
          <h3 ref={dataRef} tabIndex={-1} style={h3}>{t.yourData}</h3>
          <div style={row}>
            <button type="button" style={btn} onClick={exportAll} disabled={busy}>{t.exportData}</button>
            <button type="button" style={btn} onClick={() => signOut(false)} disabled={busy}>{t.signOut}</button>
            <button type="button" style={btn} onClick={() => signOut(true)} disabled={busy}>{t.signOutAll}</button>
          </div>
          <details style={{ marginTop: 8 }} onToggle={(e) => loadPreview((e.currentTarget as HTMLDetailsElement).open)}>
            <summary style={{ ...summary, borderLeft: `6px solid ${DANGER}`, paddingLeft: 8 }}>{t.deleteAccount}</summary>
            <form onSubmit={deleteAccount} aria-describedby={`${id}-pv`}>
              <p id={`${id}-dh`} style={{ margin: '4px 0' }}>{t.deleteHelp}</p>
              <div id={`${id}-pv`} aria-live="polite">
                {preview === undefined && <p style={{ margin: '4px 0' }}>{t.deleteChecking}</p>}
                {preview && preview.published.length === 0 && <p style={{ margin: '4px 0' }}>{t.deleteNoPublished}</p>}
                {preview && preview.published.length > 0 && (
                  <>
                    <p style={{ margin: '4px 0', fontWeight: 600 }}>{t.deletePublished}</p>
                    <ul aria-label={t.deletePublished} style={{ margin: '0 0 6px', paddingLeft: 20 }}>
                      {preview.published.map((p) => <li key={p.id}>{p.title} ({t.stateShort[p.state]})</li>)}
                    </ul>
                  </>
                )}
              </div>
              <label htmlFor={`${id}-confirm`} style={{ display: 'block', fontWeight: 600 }}>{t.deleteConfirm}</label>
              <input id={`${id}-confirm`} type="email" autoComplete="off" value={confirmEmail} onChange={(e) => setConfirmEmail(e.target.value)} aria-describedby={`${id}-dh`} style={field} />
              <div style={row}><button type="submit" style={danger} disabled={busy || !confirmEmail.trim()}>{t.deleteNow}</button></div>
            </form>
          </details>
        </>
      )}
    </section>
  );
}
