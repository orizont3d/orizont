// The how-to guides are public text from the launch, so the search engines may read them. Every howto*.html at the
// root of the public build: no robots noindex, and one canonical link to its own address on the launch site
// (Cloudflare Pages serves /howto-story.html at /howto-story, so the canonical is the address without .html). Every
// other html page of the build is either a page meant for the public (INDEXABLE) or carries noindex: an internal or
// work page (a bench, a lab, the health probe) is never indexed by accident. Used by check-public-dist.mjs.

/** The launch site, in this one place (the canonical links of public/howto*.html are written with it). */
export const HOWTO_ORIGIN = 'https://stories.maptheclouds.com';

/** A how-to page: at the root of the build, howto.html or howto-<name>.html. */
export const HOWTO_FILE = /^howto(-[a-z]+)?\.html$/;

/** The pages meant for the public besides the guides: they may be indexed. The story pages under zi/ (and their list),
 *  the text alternatives of the clips under clip/ and the films are the site's own addresses (the sitemap lists the zi/
 *  pages). Anything else must carry noindex or not be in the build. */
export const INDEXABLE = [/^index\.html$/, /^about\.html$/, /^accessibility\.html$/, /^privacy\.html$/, /^terms\.html$/, /^zi\/index\.html$/, /^zi\/[a-z0-9-]+\/(en\/)?index\.html$/, /^clip\/([a-z0-9-]+\/)?(index|ro)\.html$/, /^films\/[^/]+\/index\.html$/];

/** The canonical address a how-to page must carry. */
export const howtoCanonical = (file) => `${HOWTO_ORIGIN}/${file.replace(/\.html$/, '')}`;

const robotsNoindex = (html) => [...html.matchAll(/<meta\b[^>]*>/gi)].some(([m]) => /name\s*=\s*["']?(robots|googlebot)\b/i.test(m) && /content\s*=\s*["'][^"']*noindex/i.test(m));
const canonicals = (html) => [...html.matchAll(/<link\b[^>]*>/gi)].map(([m]) => m).filter((m) => /rel\s*=\s*["']canonical["']/i.test(m)).map((m) => m.match(/href\s*=\s*["']([^"']*)["']/i)?.[1] ?? '');

/** `files`: path inside the build (with `/`) -> text, for every .html file, plus `_headers` when there is one.
 *  Returns the how-to pages found and the problems, one line each; no problem and at least one guide = PASS. */
export function howtoIndexing(files) {
  const html = Object.keys(files).filter((f) => f.endsWith('.html')).sort();
  const howto = html.filter((f) => HOWTO_FILE.test(f));
  const problems = [];
  if (!howto.length) problems.push('no howto*.html at the root of the build (the rule reads nothing)');
  for (const f of howto) {
    const t = files[f];
    if (robotsNoindex(t)) problems.push(`${f}: robots noindex`);
    const c = canonicals(t);
    if (c.length !== 1) problems.push(`${f}: ${c.length} canonical links, want 1`);
    else if (c[0] !== howtoCanonical(f)) problems.push(`${f}: canonical ${c[0]}, want ${howtoCanonical(f)}`);
  }
  // a host header that says noindex for the whole site (or the guides) would hide them all the same
  const headers = files['_headers'] ?? '';
  let path = '';
  for (const line of headers.split('\n')) {
    if (/^\S/.test(line) && !line.startsWith('#')) path = line.trim();
    else if (/^\s+X-Robots-Tag:.*noindex/i.test(line) && (path === '/*' || path.startsWith('/howto'))) problems.push(`_headers: X-Robots-Tag noindex on ${path}`);
  }
  for (const f of html) {
    if (HOWTO_FILE.test(f) || INDEXABLE.some((re) => re.test(f))) continue;
    if (!robotsNoindex(files[f])) problems.push(`${f}: an internal page without noindex`);
  }
  return { howto, problems };
}
