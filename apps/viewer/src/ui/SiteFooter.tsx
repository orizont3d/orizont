// The footer links: a navigation landmark with its own name, on the start panel. With `onLang`, the other language is
// the row's last item, where a visitor looks for it (it stays in "..." too); its name in its own language (lang
// attribute), as the "..." item.
import { siteLinks } from '../core/site-links';
import type { Lang } from '../core/types';

import { text } from '../i18n';
export function SiteFooter({ lang, onLang }: { lang: Lang; onLang?: () => void }) {
  const other: Lang = lang === 'ro' ? 'en' : 'ro';
  return (
    <nav className="site-footer small" aria-label={text(lang, 'shell.aboutAndLegal')}>
      <ul style={{ listStyle: 'none', margin: '8px 0 0', padding: 0, display: 'flex', flexWrap: 'wrap', gap: '4px 16px' }}>
        {siteLinks(lang).map((l) => <li key={l.id}><a href={l.href}>{l.label}</a></li>)}
        {onLang && <li><button type="button" className="site-footer-lang" lang={other} onClick={onLang}>{other === 'ro' ? 'Română' : 'English'}</button></li>}
      </ul>
    </nav>
  );
}
