// +: the pieces of the site's search and sharing files, built from the day list so nothing is typed twice:
// sitemap.xml (with hreflang ro / en alternates), robots.txt, the canonical + hreflang + Open Graph / Twitter head
// tags for a page, and JSON-LD (`WebApplication` on the index, `Dataset` on a data page). Pure strings; the build
// script writes them. Absolute URLs only: with no `origin` every function returns null, never a made-up domain.
export interface Day { id: string; day: number; title: { ro: string; en: string }; description?: { ro: string; en: string }; /** the date the day's content last changed (ISO), for the sitemap's lastmod; none: no lastmod, never a guess */ lastmod?: string }
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const okOrigin = (o: string | null | undefined): string | null => { try { const u = new URL(o ?? ''); return u.protocol === 'https:' || u.protocol === 'http:' ? u.origin : null; } catch { return null; } };
/** The day's address: Romanian at /zi/<id>/, English at /zi/<id>/en/ (each a static page that forwards to the app in its language). */
export const pageUrl = (origin: string, id: string, lang: 'ro' | 'en') => `${origin}/zi/${id}/${lang === 'en' ? 'en/' : ''}`;
const xdef = (o: string, id: string) => `<xhtml:link rel="alternate" hreflang="x-default" href="${esc(pageUrl(o, id, 'ro'))}"/>`;

export interface Extra { path: string; lastmod?: string; /** the English twin of the address, for the hreflang pair */ en?: string }
const lm = (d?: string) => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? `<lastmod>${esc(d)}</lastmod>` : '');
/** Every address absolute; each day in both languages with a reciprocal hreflang pair and x-default; lastmod only when known; no priority or changefreq. */
export function sitemap(days: Day[], origin: string | null | undefined, extra: Extra[] = []): string | null {
  const o = okOrigin(origin); if (!o) return null;
  const alt = (id: string) => (['ro', 'en'] as const).map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${esc(pageUrl(o, id, l))}"/>`).join('') + xdef(o, id);
  const dayUrls = days.flatMap((d) => (['ro', 'en'] as const).map((l) => `<url><loc>${esc(pageUrl(o, d.id, l))}</loc>${lm(d.lastmod)}${alt(d.id)}</url>`));
  const ex = extra.map((e) => `<url><loc>${esc(o + e.path)}</loc>${lm(e.lastmod)}${e.en ? `<xhtml:link rel="alternate" hreflang="ro" href="${esc(o + e.path)}"/><xhtml:link rel="alternate" hreflang="en" href="${esc(o + e.en)}"/><xhtml:link rel="alternate" hreflang="x-default" href="${esc(o + e.path)}"/>` : ''}</url>`);
  const urls = [`<url><loc>${esc(o + '/')}</loc><xhtml:link rel="alternate" hreflang="ro" href="${esc(o + '/')}"/><xhtml:link rel="alternate" hreflang="en" href="${esc(o + '/?l=en')}"/><xhtml:link rel="alternate" hreflang="x-default" href="${esc(o + '/')}"/></url>`, ...ex, ...dayUrls];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
}
export const robots = (origin: string | null | undefined): string | null => { const o = okOrigin(origin); return o ? `User-agent: *\nAllow: /\nSitemap: ${o}/sitemap.xml\n` : null; };

/** canonical + hreflang + Open Graph + Twitter tags for one day page; `image` is an absolute URL or omitted (no tag, not a guess). */
export function headTags(d: Day, lang: 'ro' | 'en', origin: string | null | undefined, image?: string): string | null {
  const o = okOrigin(origin); if (!o) return null;
  const url = pageUrl(o, d.id, lang), desc = d.description?.[lang];
  const t = [
    `<link rel="canonical" href="${esc(url)}">`,
    ...(['ro', 'en'] as const).map((l) => `<link rel="alternate" hreflang="${l}" href="${esc(pageUrl(o, d.id, l))}">`),
    `<link rel="alternate" hreflang="x-default" href="${esc(pageUrl(o, d.id, 'ro'))}">`,
    `<meta property="og:type" content="website">`, `<meta property="og:title" content="${esc(d.title[lang])}">`, `<meta property="og:url" content="${esc(url)}">`,
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">`, `<meta name="twitter:title" content="${esc(d.title[lang])}">`,
  ];
  if (desc) t.push(`<meta name="description" content="${esc(desc)}">`, `<meta property="og:description" content="${esc(desc)}">`);
  if (image && okOrigin(image)) t.push(`<meta property="og:image" content="${esc(image)}">`, `<meta name="twitter:image" content="${esc(image)}">`);
  return t.join('\n');
}
export const jsonLdApp = (name: string, origin: string | null | undefined, description: string): string | null => {
  const o = okOrigin(origin); return o ? JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebApplication', name, url: o + '/', description, applicationCategory: 'GeospatialApplication', operatingSystem: 'Any' }) : null;
};
export const jsonLdDataset = (d: { name: string; description: string; licence: string; source: string; url: string; spatialCoverage?: string[]; temporalCoverage?: string }, origin: string | null | undefined): string | null => {
  const o = okOrigin(origin); if (!o || !d.licence) return null; // a dataset without a licence is not described
  return JSON.stringify({ '@context': 'https://schema.org', '@type': 'Dataset', name: d.name, description: d.description, license: d.licence, isBasedOn: d.source, url: d.url.startsWith('http') ? d.url : o + d.url, ...(d.spatialCoverage?.length ? { spatialCoverage: d.spatialCoverage.map((n) => ({ '@type': 'Place', name: n })) } : {}), ...(d.temporalCoverage ? { temporalCoverage: d.temporalCoverage } : {}) });
};
