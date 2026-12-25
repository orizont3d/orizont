// A link with no address is not drawn: no empty promise (null over wrong). The pages are static files in public/
// (accessibility.html, privacy.html, terms.html), written in English and Romanian; THIRD-PARTY-LICENSES.txt is written
// next to the build by scripts/third-party-licenses.ts.
import type { Lang } from './types';
import { PUBLIC } from './public-build';
import { HOWTO_INDEX, HOWTO_TEXT, howtoOn } from './howto-flag';

export const CONTACT_HREF: string | null = 'mailto:alexa@maptheclouds.com';
// Until the repository is public (then its issues page).
export const REPORT_HREF: string | null = `mailto:alexa@maptheclouds.com?subject=${encodeURIComponent('Report a problem: MapTheClouds Map Stories · OpenCity')}`;
/** The public repository the free code is published to: the address the export writes (tools/public-export/repo.json,
 *  CITATION.cff `repository-code`; tools/public-export/repo.test.mjs checks they agree). */
export const PUBLIC_REPO = 'https://github.com/orizont3d/orizont';
/** The repository the footer's Source code link opens; null hides the link. The code is Apache-2.0, which asks for no
 *  such link: it stays our choice, and the terms, section 16, say it leads to the published code. The repository goes
 *  public in the common launch, so the link is on. The About page names the same address. */
export const SOURCE_REPO: string | null = PUBLIC_REPO;
/** Law 365/2002 art. 5: the provider's name, address, registration numbers and contact, one click from every page. */
export const LEGAL_HREF: Record<Lang, string> = { en: 'terms.html#provider', ro: 'terms.html#furnizor' };

export interface SiteLink { id: 'howto' | 'about' | 'sources' | 'accessibility' | 'privacy' | 'terms' | 'legal' | 'source' | 'licenses' | 'contact' | 'report'; href: string; label: string }

const LABEL: Record<Lang, Record<Exclude<SiteLink['id'], 'howto'>, string>> = {
  en: { about: 'About', sources: 'Sources and licenses', accessibility: 'Accessibility', privacy: 'Privacy', terms: 'Terms', legal: 'Legal information', source: 'Source code', licenses: 'Open-source licenses', contact: 'Contact', report: 'Report a problem' },
  ro: { about: 'Despre', sources: 'Surse și licențe', accessibility: 'Accesibilitate', privacy: 'Confidențialitate', terms: 'Termeni', legal: 'Date legale', source: 'Cod sursă', licenses: 'Licențe open source', contact: 'Contact', report: 'Raportează o problemă' },
};

/** The commit the page was built from (`<meta name="build">`, scripts/build-stamp.ts), or null in dev and tests. */
export function buildCommit(doc: Pick<Document, 'querySelector'> | null = typeof document === 'undefined' ? null : document): string | null {
  return doc?.querySelector<HTMLMetaElement>('meta[name="build"]')?.content ?? null;
}

/** The source of the running build: the exact commit when the build was made from a clean tree, else the repository. */
export function sourceHref(commit: string | null, repo: string | null = SOURCE_REPO): string | null {
  if (!repo) return null;
  return commit && /^[0-9a-f]{7,40}$/.test(commit) ? `${repo}/tree/${commit}` : repo;
}

export function siteLinks(lang: Lang, contact: string | null = CONTACT_HREF, report: string | null = REPORT_HREF, commit: string | null = PUBLIC ? null : buildCommit(), repo: string | null = SOURCE_REPO, howto: boolean = howtoOn()): SiteLink[] {
  const l = LABEL[lang], source = sourceHref(commit, repo);
  const all: (SiteLink | null)[] = [
    howto ? { id: 'howto', href: HOWTO_INDEX, label: HOWTO_TEXT[lang].guides } : null,
    { id: 'about', href: 'about.html', label: l.about },
    // The one page of the sources and their licenses is the credits list on the about page
    { id: 'sources', href: 'about.html#credits', label: l.sources },
    { id: 'accessibility', href: 'accessibility.html', label: l.accessibility },
    { id: 'privacy', href: 'privacy.html', label: l.privacy },
    { id: 'terms', href: 'terms.html', label: l.terms },
    { id: 'legal', href: LEGAL_HREF[lang], label: l.legal },
    source ? { id: 'source', href: source, label: l.source } : null,
    { id: 'licenses', href: 'THIRD-PARTY-LICENSES.txt', label: l.licenses },
    contact ? { id: 'contact', href: contact, label: l.contact } : null,
    report ? { id: 'report', href: report, label: l.report } : null,
  ];
  return all.filter((x): x is SiteLink => !!x);
}
