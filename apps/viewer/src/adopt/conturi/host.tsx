import type { AccountHostProps } from './bridge';
import { useState } from 'react';
import AccountPanel, { type PanelSection } from './AccountPanel';
import type { Account } from './core';
import LocalProjectsPanel from './LocalProjects';
import type { LocalStore } from './local';
import OrgPanel, { SsoSignIn } from './OrgPanel';
import { sharedOrgsClient, takeSsoResult } from './orgs';
import SignIn from './SignIn';
import { setAccount } from './session';
import { useAccountWiring, type WiringInput } from './wiring';

type Lang = 'en' | 'ro';

export function WiredPanel({ map, place, app, lang, onClose, section, local }: WiringInput & { lang: Lang; onClose: () => void; section?: PanelSection | null; local?: LocalStore }) {
  const w = useAccountWiring({ map, place, app });
  const orgs = sharedOrgsClient();
  const [sso] = useState(takeSsoResult); // #od-sso=ok | error:<reason>, read once and removed from the address bar
  return <AccountPanel client={w.client} lang={lang} currentProject={w.currentProject} onOpen={w.onOpen} linkToken={w.token} onLinkTokenUsed={w.dropToken} emailLink={w.link}
    onClose={onClose} section={section} onAccountChange={setAccount} local={local}
    signedOutExtra={orgs && <SsoSignIn client={orgs} lang={lang} result={sso} />}
    signedInExtra={orgs && <OrgPanel client={orgs} lang={lang} currentProject={w.currentProject} onOpen={w.onOpen} />} />;
}

export function WiredSignIn({ map, place, app, lang, onClose, onDone }: WiringInput & { lang: Lang; onClose: () => void; onDone: (a: Account, created: boolean, note?: string) => void }) {
  const w = useAccountWiring({ map, place, app });
  const orgs = sharedOrgsClient();
  return <SignIn client={w.client} lang={lang} linkToken={w.token} onLinkTokenUsed={w.dropToken} emailLink={w.link} onEmailLinkUsed={w.dropToken} onDone={onDone} onClose={onClose}
    google={w.google} onGoogleUsed={w.dropToken}
    extra={orgs && <SsoSignIn client={orgs} lang={lang} result={null} />} />;
}

export function WiredLocal({ map, place, app, lang, onClose, onSignIn, local }: WiringInput & { lang: Lang; onClose: () => void; onSignIn?: () => void; local?: LocalStore }) {
  const w = useAccountWiring({ map, place, app });
  return <LocalProjectsPanel lang={lang} currentProject={w.currentProject} onOpen={w.onOpen} onClose={onClose} onSignIn={w.client ? onSignIn : undefined} local={local} />;
}

export default function AccountHost({ map, lang, place, app, onClose }: AccountHostProps) {
  return <WiredPanel map={map} place={place} app={app} lang={lang} onClose={onClose} />;
}
