// The account button of the topbar. Signed out: "Sign in" opens the sign-in dialog, and a small menu button next to it
// holds "Projects in this browser". Signed in: an account menu (the WAI-ARIA menu button pattern): My projects,
// Projects in this browser, Your data, Sign out, Sign out on all devices. After a sign-in the dialog closes, the focus
// comes back to this button, the status says "Signed in as..." / "Your account is ready.", and when this browser holds
// projects a banner offers to move them into the account without blocking anything. Nothing is asked of the service
// before the person uses it (R-AUTH-1): after a reload the button says "Account" from a one-character hint. A sign-in
// link in the address (#od-signin=...) opens the dialog by itself, an organization sign-in's return (#od-sso=...) the
// panel.
import { useEffect, useId, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import type { Map as MLMap } from 'maplibre-gl';
import type { AccountAppBridge } from './bridge';
import type { PanelSection } from './AccountPanel';
import { emailLink, signinToken, type Account } from './core';
import { FLOW_STRINGS } from './flowStrings';
import { defaultStore, type LocalStore } from './local';
import { googleReturn } from './google';
import { ssoResult } from './orgs';
import { WiredLocal, WiredPanel, WiredSignIn } from './host';
import { getAccount, setAccount, sharedClient, subscribe, wasSignedIn } from './session';
import { DOCK, DOCK_INNER } from './dock';
import { clearPending, readPending } from '@orizont3d/viewer/adopt/conturi/gate';
import { STRINGS } from './strings';
import './account.css';

export interface AccountMenuProps {
  lang: 'en' | 'ro';
  place: string;
  map?: MLMap | null;
  app?: AccountAppBridge;
  /** The host's button class. */
  className?: string;
  /** The projects kept in this browser (IndexedDB by default); tests pass a memory store. */
  local?: LocalStore;
}

const MENU: CSSProperties = { position: 'absolute', top: 'calc(100% + 4px)', right: 0, zIndex: 1000, minWidth: 260, margin: 0, padding: 4, listStyle: 'none', borderRadius: 8, border: '2px solid var(--acc-line)' };
const ITEM: CSSProperties = { display: 'block', width: '100%', minHeight: 44, padding: '0 12px', textAlign: 'left', background: 'transparent', color: 'var(--acc-ink)', border: 0, borderRadius: 4, font: 'inherit', cursor: 'pointer' };
const AVATAR: CSSProperties = { display: 'inline-grid', placeItems: 'center', width: 22, height: 22, borderRadius: '50%', background: 'var(--text-primary, #14171a)', color: 'var(--surface-base, #ffffff)', fontWeight: 700, fontSize: 12, marginRight: 6 };
const HIDDEN: CSSProperties = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' };

type View = null | { kind: 'signin' } | { kind: 'account'; section: PanelSection | null } | { kind: 'local' };
type Choice = 'projects' | 'local' | 'data' | 'signOut' | 'signOutAll';

export default function AccountMenu({ lang, place, map = null, app, className = 'chip', local: localIn }: AccountMenuProps) {
  const t = STRINGS[lang], f = FLOW_STRINGS[lang], id = useId();
  const account = useSyncExternalStore(subscribe, getAccount, getAccount);
  const signedIn = !!account || (account === undefined && wasSignedIn());
  const [menu, setMenu] = useState(false);
  const [view, setView] = useState<View>(() => {
    if (typeof window === 'undefined') return null;
    if (signinToken(window.location.hash) || emailLink(window.location.hash) || googleReturn(window.location.hash)) return { kind: 'signin' };
    if (ssoResult(window.location.hash)) return { kind: 'account', section: null };
    if (readPending()) return { kind: 'signin' }; // a reload in the middle of a sign-in reopens "Check your email"
    return null;
  });
  const [banner, setBanner] = useState(0);
  const [said, setSaid] = useState('');
  const btn = useRef<HTMLButtonElement>(null), more = useRef<HTMLButtonElement>(null), wrap = useRef<HTMLSpanElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const choices: Choice[] = signedIn ? ['projects', 'local', 'data', 'signOut', 'signOutAll'] : ['local'];
  const labels: Record<Choice, string> = { projects: t.myProjects, local: f.localProjects, data: t.yourData, signOut: t.signOut, signOutAll: t.signOutAll };
  const menuButton = () => (signedIn ? btn : more).current;

  useEffect(() => {
    if (!menu) return undefined;
    const away = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [menu]);

  const viewOpen = !!view;
  useEffect(() => { if (menu) window.dispatchEvent(new CustomEvent('od-overlay-open', { detail: { group: 'bar', id: 'account' } })); }, [menu]);
  useEffect(() => { if (viewOpen) window.dispatchEvent(new CustomEvent('od-overlay-open', { detail: { group: 'end', id: 'account' } })); }, [viewOpen]);
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ group: string; id: string }>).detail;
      if (!d || d.id === 'account') return;
      if (d.group === 'bar') setMenu(false);
      if (d.group === 'end') setView((v) => (v && v.kind !== 'signin' ? null : v));
    };
    window.addEventListener('od-overlay-open', on);
    return () => window.removeEventListener('od-overlay-open', on);
  }, []);

  const focusItem = (i: number) => setTimeout(() => items.current[(i + choices.length) % choices.length]?.focus(), 0);
  const openMenu = (first: number) => { setMenu(true); focusItem(first); };
  const closeMenu = () => { setMenu(false); menuButton()?.focus(); };
  const show = (v: View) => { setMenu(false); setSaid(''); setBanner(0); setView(v); };
  const backToButton = () => requestAnimationFrame(() => btn.current?.focus());
  const closeView = () => { if (view?.kind === 'signin') clearPending(); setView(null); backToButton(); };
  const signOut = async (all: boolean) => {
    closeMenu(); setView(null); setBanner(0);
    const c = sharedClient();
    try { if (c) await (all ? c.logoutAll() : c.logout()); } catch { /* an ended session is signed out anyway */ }
    setAccount(null); setSaid(t.signedOut);
  };
  // The dialog closes, the button (now the account menu) takes the focus back, the status says what happened,
  // and the browser's projects are offered to the account in a banner
  const onSignedIn = (a: Account, created: boolean, note?: string) => {
    clearPending(); setAccount(a); setView(null);
    const done = note ?? (created ? f.ready : f.signedInAs(a.email));
    setSaid(done); backToButton();
    void (async () => {
      let n = 0;
      try { n = (await (localIn ?? defaultStore()).list()).length; } catch { n = 0; }
      if (n > 0) { setBanner(n); setSaid(`${done} ${f.banner(n)}`); }
    })();
  };
  const choose = (c: Choice) => {
    if (c === 'projects') show({ kind: 'account', section: 'projects' });
    else if (c === 'data') show({ kind: 'account', section: 'data' });
    else if (c === 'local') show({ kind: 'local' });
    else void signOut(c === 'signOutAll');
  };

  const onButtonKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openMenu(0); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); openMenu(choices.length - 1); }
  };
  const onItemKey = (e: KeyboardEvent, i: number) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); focusItem(i + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); focusItem(i - 1); }
    else if (e.key === 'Home') { e.preventDefault(); focusItem(0); }
    else if (e.key === 'End') { e.preventDefault(); focusItem(choices.length - 1); }
    else if (e.key === 'Escape') { e.preventDefault(); closeMenu(); }
    else if (e.key === 'Tab') setMenu(false);
  };

  const initial = account?.email ? account.email[0].toUpperCase() : null;
  const menuId = `${id}-m`, buttonId = signedIn ? `${id}-b` : `${id}-more`;
  const dock = (child: React.ReactNode) => (typeof document !== 'undefined' ? createPortal(<div style={DOCK}><div style={DOCK_INNER}>{child}</div></div>, document.body) : null);

  return (
    <span ref={wrap} className="od-acc" style={{ position: 'relative', display: 'inline-flex', gap: 4, background: 'transparent', font: 'inherit', color: 'inherit' }}>
      {signedIn ? (
        <button ref={btn} id={buttonId} type="button" className={className} style={{ minHeight: 44 }} aria-haspopup="menu" aria-expanded={menu} aria-controls={menu ? menuId : undefined}
          aria-label={t.menu(account?.email ?? null)} onClick={() => (menu ? setMenu(false) : openMenu(0))} onKeyDown={onButtonKey}>
          {initial && <span aria-hidden="true" style={AVATAR}>{initial}</span>}{t.account}
        </button>
      ) : (
        <>
          <button ref={btn} type="button" className={className} style={{ minHeight: 44 }} aria-haspopup="dialog" aria-expanded={view?.kind === 'signin'}
            onClick={() => (view?.kind === 'signin' ? closeView() : show({ kind: 'signin' }))}>{f.signInButton}</button>
          <button ref={more} id={buttonId} type="button" className={className} style={{ minHeight: 44, minWidth: 44 }} aria-haspopup="menu" aria-expanded={menu}
            aria-controls={menu ? menuId : undefined} aria-label={f.moreOptions} onClick={() => (menu ? setMenu(false) : openMenu(0))} onKeyDown={onButtonKey}>
            <span aria-hidden="true">▾</span>
          </button>
        </>
      )}
      {menu && (
        <ul role="menu" id={menuId} aria-labelledby={buttonId} className="od-acc" style={MENU}>
          {choices.map((c, i) => (
            <li key={c} role="none">
              <button type="button" role="menuitem" tabIndex={-1} ref={(el) => { items.current[i] = el; }} style={ITEM}
                onKeyDown={(e) => onItemKey(e, i)} onClick={() => choose(c)}>{labels[c]}</button>
            </li>
          ))}
        </ul>
      )}
      <span role="status" style={HIDDEN}>{said}</span>
      {view?.kind === 'signin' && (
        <WiredSignIn map={map} place={place} app={app} lang={lang} onDone={onSignedIn} onClose={closeView} />
      )}
      {view?.kind === 'account' && dock(<WiredPanel key={view.section ?? 'all'} map={map} place={place} app={app} lang={lang} section={view.section} onClose={closeView} local={localIn} />)}
      {view?.kind === 'local' && dock(
        <WiredLocal map={map} place={place} app={app} lang={lang} local={localIn} onClose={closeView}
          onSignIn={signedIn ? undefined : () => show({ kind: 'signin' })} />,
      )}
      {banner > 0 && !view && dock(
        <section className="od-acc od-acc-banner od-acc-banner-dock" aria-label={f.bannerRegion}>
          <p>{f.banner(banner)}</p>
          <div className="od-acc-row">
            <button type="button" className="od-acc-btn" onClick={() => show({ kind: 'account', section: 'move' })}>{f.choose}</button>
            <button type="button" className="od-acc-btn" onClick={() => { setBanner(0); btn.current?.focus(); }}>{f.notNow}</button>
          </div>
        </section>,
      )}
    </span>
  );
}
