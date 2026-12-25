// The organizations part of the account panel (ADR sect. 16): the invitations waiting for me (accept / decline), the
// organization switcher, my role, the members (owner: change a role with "Apply", remove with a second click, invite by
// email, withdraw a pending invitation), the shared projects (open; editor: save the current view there), leave, and
// "New organization" when the account may create one. And SsoSignIn: "Sign in with your organization" on the sign-in
// step, a plain link to the service (a top-level navigation), with the result of a return announced.
// Same rules as AccountPanel: real controls with visible labels, every message in a status or alert region, nothing by
// color alone, 44 px targets; the service checks every role, the panel only hides what would be refused.
import { useEffect, useId, useState, type CSSProperties, type FormEvent } from 'react';
import { AccountsError, isEmail, type OdProjectLike } from './core';
import { ORG_STRINGS } from './orgStrings';
import { can, ORG_ROLES, readPick, writePick, type OrgDetail, type OrgList, type OrgProject, type OrgRole, type OrgsClient, type SsoInfo, type SsoResult } from './orgs';

type Lang = 'en' | 'ro';
const INK = '#14171a', BORDER = '#5f6670', ACCENT = '#0b5cad', DANGER = '#8a1f1f', BG = '#ffffff', NOTE = '#f3f5f8';
const target: CSSProperties = { minHeight: 44, minWidth: 44, boxSizing: 'border-box', font: 'inherit', color: INK };
const btn: CSSProperties = { ...target, border: `2px solid ${BORDER}`, borderRadius: 6, background: BG, padding: '0 12px', cursor: 'pointer' };
const primary: CSSProperties = { ...btn, background: ACCENT, borderColor: ACCENT, color: '#ffffff', fontWeight: 600 };
const danger: CSSProperties = { ...btn, borderColor: DANGER, color: DANGER, fontWeight: 600 };
const field: CSSProperties = { ...target, border: `2px solid ${BORDER}`, borderRadius: 6, background: BG, padding: '0 8px', width: '100%' };
const row: CSSProperties = { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', margin: '6px 0' };
const list: CSSProperties = { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 };
const card: CSSProperties = { border: `1px solid ${BORDER}`, borderRadius: 6, padding: 8 };
const note: CSSProperties = { background: NOTE, border: `1px solid ${BORDER}`, borderRadius: 6, padding: 8, margin: '6px 0' };
const h3: CSSProperties = { fontSize: 15, margin: '16px 0 4px' };
const h4: CSSProperties = { fontSize: 14, margin: '12px 0 4px' };
const label: CSSProperties = { display: 'block', fontWeight: 600 };
const date = (s: string) => s.slice(0, 10);

export interface OrgPanelProps {
  client: OrgsClient;
  lang: Lang;
  currentProject: (title: string) => OdProjectLike;
  onOpen: (p: OdProjectLike) => 'ok' | 'other-place';
}

export default function OrgPanel({ client, lang, currentProject, onOpen }: OrgPanelProps) {
  const t = ORG_STRINGS[lang];
  const id = useId();
  const [data, setData] = useState<OrgList | null>(null);
  const [pick, setPick] = useState<string | null>(() => readPick());
  const [detail, setDetail] = useState<OrgDetail | null>(null);
  const [projects, setProjects] = useState<OrgProject[]>([]);
  const [roles, setRoles] = useState<Record<string, OrgRole>>({});
  const [confirm, setConfirm] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<OrgRole>('viewer');
  const [newName, setNewName] = useState('');
  const [title, setTitle] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const say = (e: unknown) => {
    const code = e instanceof AccountsError ? (e.status === 0 ? 'network' : e.code) : 'other';
    setError(t.errors[code] ?? t.errors.other);
  };
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError(''); setStatus('');
    try { await fn(); } catch (e) { say(e); if (e instanceof AccountsError && e.code === 'not-found') await load().catch(() => {}); } finally { setBusy(false); }
  };
  const loadOrg = async (oid: string | null) => {
    if (!oid) { setDetail(null); setProjects([]); return; }
    const [d, p] = await Promise.all([client.get(oid), client.projects(oid)]);
    setDetail(d); setProjects(p.projects); setRoles(Object.fromEntries(d.memberList.map((m) => [m.id, m.role]))); setConfirm(null);
  };
  const load = async (prefer?: string | null) => {
    const l = await client.list();
    setData(l);
    const want = prefer ?? pick;
    const chosen = l.organizations.find((o) => o.id === want)?.id ?? l.organizations[0]?.id ?? null;
    setPick(chosen); writePick(chosen);
    await loadOrg(chosen);
  };
  useEffect(() => { run(() => load()); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [client]);

  const switchTo = (oid: string) => run(async () => {
    setPick(oid); writePick(oid); await loadOrg(oid);
    const o = data?.organizations.find((x) => x.id === oid);
    if (o) setStatus(t.showing(o.name));
  });

  const createOrg = (e: FormEvent) => { e.preventDefault(); const n = newName.trim(); if (!n || n.length > 100) { setError(t.badName); return; }
    run(async () => { const o = await client.create(n); setNewName(''); await load(o.id); setStatus(t.created(o.name)); }); };
  const accept = (iid: string, name: string) => run(async () => { const o = await client.accept(iid); await load(o.id); setStatus(t.accepted(name)); });
  const decline = (iid: string, name: string) => run(async () => { await client.decline(iid); await load(); setStatus(t.declined(name)); });
  const applyRole = (uid: string, email: string) => run(async () => {
    const r = roles[uid]; await client.setRole(detail!.id, uid, r); await load(detail!.id); setStatus(t.roleChanged(email, t.roles[r]));
  });
  const removeMember = (uid: string, email: string) => {
    if (confirm !== uid) { setConfirm(uid); return; }
    run(async () => { await client.removeMember(detail!.id, uid); await load(detail!.id); setStatus(t.removed(email)); });
  };
  const leave = (uid: string) => {
    if (confirm !== `leave:${uid}`) { setConfirm(`leave:${uid}`); return; }
    const name = detail!.name;
    run(async () => { await client.removeMember(detail!.id, uid); await load(null); setStatus(t.left(name)); });
  };
  const invite = (e: FormEvent) => { e.preventDefault(); const em = inviteEmail.trim(); if (!isEmail(em)) { setError(t.badEmail); return; }
    run(async () => { const i = await client.invite(detail!.id, em, inviteRole, lang); setInviteEmail(''); await loadOrg(detail!.id); setStatus(i.mailed === false ? t.invitedNoMail(i.email) : t.invited(i.email)); }); };
  const withdraw = (iid: string, email: string) => run(async () => { await client.withdraw(detail!.id, iid); await loadOrg(detail!.id); setStatus(t.withdrawn(email)); });
  const open = (p: OrgProject) => run(async () => {
    const doc = await client.openProject(detail!.id, p.id);
    if (onOpen(doc) === 'other-place') setError(t.otherPlace(doc.place)); else setStatus(t.opened(p.title));
  });
  const saveView = (e: FormEvent) => { e.preventDefault(); const tt = title.trim(); if (!tt) { setError(t.badTitle); return; }
    run(async () => { const m = await client.createProject(detail!.id, currentProject(tt)); setTitle(''); await loadOrg(detail!.id); setStatus(t.savedShared(m.title, detail!.name)); }); };

  const me = detail?.memberList.find((m) => m.you);
  const manage = !!detail && can.manage(detail.role);

  return (
    <section aria-labelledby={`${id}-oh`} aria-busy={busy}>
      <h3 id={`${id}-oh`} style={h3}>{t.orgs}</h3>
      <div role="status" aria-live="polite" style={{ minHeight: 20 }}>{status}</div>
      {error && <p role="alert" style={{ color: DANGER, fontWeight: 600, margin: '4px 0' }}>{error}</p>}

      {data && data.invitations.length > 0 && (
        <div style={note}>
          <h4 style={{ ...h4, marginTop: 0 }}>{t.yourInvites}</h4>
          <ul style={list}>
            {data.invitations.map((i) => (
              <li key={i.id}>
                <div>{t.inviteTo(i.orgName ?? '', t.roles[i.role])}</div>
                <div style={row}>
                  <button type="button" style={primary} aria-label={t.accept(i.orgName ?? '')} onClick={() => accept(i.id, i.orgName ?? '')} disabled={busy}>{t.acceptWord}</button>
                  <button type="button" style={btn} aria-label={t.decline(i.orgName ?? '')} onClick={() => decline(i.id, i.orgName ?? '')} disabled={busy}>{t.declineWord}</button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {data && data.organizations.length === 0 && <p style={{ margin: '4px 0' }}>{t.none}</p>}
      {data && data.organizations.length > 0 && (
        <>
          <label htmlFor={`${id}-sw`} style={label}>{t.switcher}</label>
          <select id={`${id}-sw`} value={pick ?? ''} onChange={(e) => switchTo(e.target.value)} style={field} disabled={busy}>
            {data.organizations.map((o) => <option key={o.id} value={o.id}>{`${o.name} (${t.roles[o.role]})`}</option>)}
          </select>
        </>
      )}

      {detail && (
        <>
          <p style={{ margin: '6px 0 2px', fontWeight: 600 }}>{t.yourRole(t.roles[detail.role])}</p>
          <p style={{ margin: '0 0 6px', fontSize: 13 }}>{t.roleHelp}</p>

          <h4 id={`${id}-mh`} style={h4}>{t.members} ({detail.memberList.length})</h4>
          <ul aria-labelledby={`${id}-mh`} style={list}>
            {detail.memberList.map((m) => (
              <li key={m.id} style={card}>
                <div style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{m.email} {m.you && t.you}</div>
                <div style={{ fontSize: 13 }}>{t.roles[m.role]}{m.via === 'sso' ? `, ${t.viaSso}` : ''}</div>
                {manage && !m.you && (
                  <div style={row}>
                    <select aria-label={t.roleOf(m.email)} value={roles[m.id] ?? m.role} onChange={(e) => setRoles({ ...roles, [m.id]: e.target.value as OrgRole })} style={{ ...field, width: 'auto' }} disabled={busy}>
                      {ORG_ROLES.map((r) => <option key={r} value={r}>{t.roles[r]}</option>)}
                    </select>
                    <button type="button" style={btn} aria-label={t.applyRole(m.email)} onClick={() => applyRole(m.id, m.email)} disabled={busy || (roles[m.id] ?? m.role) === m.role}>{t.apply}</button>
                    <button type="button" style={confirm === m.id ? { ...danger, background: '#fbeaea' } : danger} aria-label={confirm === m.id ? t.confirmRemove(m.email) : t.removeMember(m.email)}
                      onClick={() => removeMember(m.id, m.email)} disabled={busy}>{confirm === m.id ? t.confirm : t.remove}</button>
                  </div>
                )}
              </li>
            ))}
          </ul>

          {manage && (
            <form onSubmit={invite} noValidate style={{ marginTop: 8 }}>
              <h4 style={h4}>{t.invite}</h4>
              <label htmlFor={`${id}-ie`} style={label}>{t.inviteEmail}</label>
              <input id={`${id}-ie`} type="email" autoComplete="off" inputMode="email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} aria-describedby={`${id}-ih`} style={field} />
              <label htmlFor={`${id}-ir`} style={{ ...label, marginTop: 6 }}>{t.inviteRole}</label>
              <select id={`${id}-ir`} value={inviteRole} onChange={(e) => setInviteRole(e.target.value as OrgRole)} style={field}>
                {ORG_ROLES.map((r) => <option key={r} value={r}>{t.roles[r]}</option>)}
              </select>
              <p id={`${id}-ih`} style={{ margin: '2px 0 6px', fontSize: 13 }}>{t.inviteHelp}</p>
              <button type="submit" style={primary} disabled={busy}>{t.inviteDo}</button>
            </form>
          )}
          {manage && detail.invitations.length > 0 && (
            <>
              <h4 id={`${id}-ph`} style={h4}>{t.pending}</h4>
              <ul aria-labelledby={`${id}-ph`} style={list}>
                {detail.invitations.map((i) => (
                  <li key={i.id} style={{ ...row, justifyContent: 'space-between' }}>
                    <span style={{ overflowWrap: 'anywhere' }}>{i.email}, {t.roles[i.role]}, {t.expires(date(i.expiresAt))}</span>
                    <button type="button" style={btn} aria-label={t.withdraw(i.email)} onClick={() => withdraw(i.id, i.email)} disabled={busy}>{t.remove}</button>
                  </li>
                ))}
              </ul>
            </>
          )}

          <h4 id={`${id}-sh`} style={h4}>{t.shared}</h4>
          {projects.length === 0 ? <p style={{ margin: '4px 0' }}>{t.noShared}</p> : (
            <ul aria-labelledby={`${id}-sh`} style={list}>
              {projects.map((p) => (
                <li key={p.id} style={{ ...row, justifyContent: 'space-between' }}>
                  <span style={{ overflowWrap: 'anywhere' }}>{p.title} <span style={{ fontSize: 13 }}>({p.place}, {date(p.updatedAt)})</span></span>
                  <button type="button" style={btn} aria-label={t.open(p.title)} onClick={() => open(p)} disabled={busy}>{t.openWord}</button>
                </li>
              ))}
            </ul>
          )}
          {can.write(detail.role) && (
            <form onSubmit={saveView} noValidate style={{ marginTop: 8 }}>
              <label htmlFor={`${id}-st`} style={label}>{t.saveTitle}</label>
              <input id={`${id}-st`} type="text" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} style={field} />
              <div style={row}><button type="submit" style={btn} disabled={busy}>{t.saveShared}</button></div>
            </form>
          )}
          {me && (
            <div style={row}>
              <button type="button" style={confirm === `leave:${me.id}` ? { ...danger, background: '#fbeaea' } : danger} onClick={() => leave(me.id)} disabled={busy}>
                {confirm === `leave:${me.id}` ? t.confirmLeave : t.leave}
              </button>
            </div>
          )}
        </>
      )}

      {data && (data.canCreate ? (
        <form onSubmit={createOrg} noValidate style={{ marginTop: 8 }}>
          <h4 style={h4}>{t.create}</h4>
          <label htmlFor={`${id}-on`} style={label}>{t.createName}</label>
          <input id={`${id}-on`} type="text" maxLength={100} value={newName} onChange={(e) => setNewName(e.target.value)} style={field} />
          <div style={row}><button type="submit" style={btn} disabled={busy}>{t.createDo}</button></div>
        </form>
      ) : <p style={{ margin: '6px 0', fontSize: 13 }}>{t.cannotCreate}</p>)}
    </section>
  );
}

/** "Sign in with your organization", under the email step; shown only when the service says SSO is on. */
export function SsoSignIn({ client, lang, result, hint }: { client: OrgsClient; lang: Lang; result: SsoResult | null; hint?: string }) {
  const t = ORG_STRINGS[lang];
  const id = useId();
  const [info, setInfo] = useState<SsoInfo | null>(null);
  useEffect(() => { let alive = true; client.sso().then((i) => { if (alive) setInfo(i); }, () => { if (alive) setInfo(null); }); return () => { alive = false; }; }, [client]);
  const failed = result && !result.ok ? t.ssoErrors[result.reason] : null;
  if (!info?.enabled && !failed) return null;
  return (
    <div style={{ marginTop: 10 }}>
      {failed && <p role="alert" style={{ color: DANGER, fontWeight: 600, margin: '4px 0' }}>{failed}</p>}
      {info?.enabled && (
        <>
          <p style={{ margin: '4px 0', textAlign: 'center' }}>{t.sso.or}</p>
          <a href={client.ssoStart(hint)} aria-describedby={`${id}-sh`} style={{ ...btn, display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none', fontWeight: 600 }}>{t.sso.orgSignIn}</a>
          <p id={`${id}-sh`} style={{ margin: '2px 0 8px', fontSize: 13 }}>{t.sso.help}</p>
        </>
      )}
    </div>
  );
}
