// The public build's footer: Source code opens the public repository, Sources and licenses leads to the credits,
// Report a problem is a mailto.
import { describe, expect, it, vi } from 'vitest';

vi.mock('./public-build', () => ({ PUBLIC: true }));
vi.mock('./site-links', async (orig) => orig());

describe('footer links in the public build', () => {
  // The repository is public at the launch, so SOURCE_REPO = PUBLIC_REPO. The public build links the repository
  // itself, never a /tree/<commit> of a full build (that commit does not exist there).
  it('Source code opens the public repository root, in both languages', async () => {
    const doc = { querySelector: () => ({ content: 'abc1234' }) };
    vi.stubGlobal('document', doc);
    const { siteLinks, SOURCE_REPO, PUBLIC_REPO } = await import('./site-links');
    expect(PUBLIC_REPO).toBe('https://github.com/orizont3d/orizont');
    expect(SOURCE_REPO).toBe(PUBLIC_REPO);
    for (const lang of ['en', 'ro'] as const) {
      const links = siteLinks(lang);
      expect(links.find((l) => l.id === 'source')).toEqual({ id: 'source', href: PUBLIC_REPO, label: lang === 'en' ? 'Source code' : 'Cod sursă' });
      expect(links.filter((l) => /github|gitlab|codeberg|\/tree\//i.test(l.href)).map((l) => l.href)).toEqual([PUBLIC_REPO]);
      expect(links.find((l) => l.id === 'sources')!.href).toBe('about.html#credits');
    }
    vi.unstubAllGlobals();
  });
  it('the rendered public footer links the repository once, as Source code (EN and RO)', async () => {
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { SiteFooter } = await import('../ui/SiteFooter');
    for (const lang of ['en', 'ro'] as const) {
      const html = renderToStaticMarkup(createElement(SiteFooter, { lang }));
      expect(html).toContain('about.html');
      expect(html.match(/github\.com/g)).toHaveLength(1);
      expect(html).toContain(`href="https://github.com/orizont3d/orizont">${lang === 'en' ? 'Source code' : 'Cod sursă'}</a>`);
    }
  });
  // While the accounts stay closed (ACCOUNTS_PUBLIC_ENABLED off), a visitor reports a map or its data with no
  // account: the footer's Report a problem is a plain mailto in both languages, never the signed-in form.
  it('Report a problem works without an account: a mailto in English and Romanian', async () => {
    const { siteLinks, REPORT_HREF } = await import('./site-links');
    expect(REPORT_HREF).toMatch(/^mailto:[^@\s]+@[^@\s?]+\?subject=/);
    for (const lang of ['en', 'ro'] as const) {
      const report = siteLinks(lang).find((l) => l.id === 'report');
      expect(report?.href).toBe(REPORT_HREF);
      expect(report?.label).toBe(lang === 'en' ? 'Report a problem' : 'Raportează o problemă');
    }
  });
  // The same path as the visitor sees it: the rendered public footer draws Report a problem as a plain link to that
  // mailto (no form, no button, no sign-in) in both languages.
  it('the rendered public footer reports a problem through the mailto, with no form and no sign-in', async () => {
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { SiteFooter } = await import('../ui/SiteFooter');
    const { REPORT_HREF } = await import('./site-links');
    const href = REPORT_HREF!.replace(/&/g, '&amp;');
    for (const [lang, label] of [['en', 'Report a problem'], ['ro', 'Raportează o problemă']] as const) {
      const html = renderToStaticMarkup(createElement(SiteFooter, { lang }));
      const a = html.match(new RegExp(`<a [^>]*href="([^"]+)"[^>]*>${label}</a>`));
      expect(a?.[1]).toBe(href);
      expect(html).not.toMatch(/<form|<button|sign in|log in|conectare|autentificare/i);
    }
  });
});
