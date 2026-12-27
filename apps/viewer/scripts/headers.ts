// The security headers of the static host (Cloudflare Pages / Workers static assets read `_headers`; any other host
// takes the same lines). dist/_headers is written after the build, from ONE table of the origins the page reads from
// (each with the file that proves it, checked by a test), the data host and the live proxy from the build's own
// VITE_DATA_BASE / VITE_LIVE_PROXY_URL, and nothing typed twice.
//
// Content-Security-Policy is Report-Only first, as the ops rule says (H8): read the violations in the browser's
// console (there is no report endpoint, so there is no `report-uri`), a week of normal use, then the same value goes
// out as `Content-Security-Policy`. HSTS: one year, no `preload`, no `includeSubDomains`. Cloudflare joins the values
// of several matching rules, it does not replace them, so a header is set by exactly one rule: the common ones on
// `/*`, the CSP only on the pages that need it.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

export type Directive = 'connect-src' | 'img-src' | 'media-src';
export interface CspOrigin {
  origin: string; directives: Directive[];
  /** The file (from the repository root) and the text in it that prove the page reads from this origin. */
  evidence: { file: string; needle: string };
  why: string;
}

/** Every outside origin the public app reads from. A new one is added here (the test lists the ones found in the loaders). */
// An origin in the CSP that nothing needs is an origin a stray request could use: a host the public build never requests
// is not here. The origins an app of your own adds come from its environment (HEADERS_EXTRA_ORIGINS,
// HEADERS_EXTRA_CONNECT).
export const CSP_ORIGINS: CspOrigin[] = [
  { origin: 'https://tiles.openfreemap.org', directives: ['connect-src', 'img-src'], evidence: { file: 'themes/noapte/theme.json', needle: 'https://tiles.openfreemap.org/styles/' }, why: 'base map style, vector tiles, sprites and glyph fonts' },
  { origin: 'https://s3.amazonaws.com', directives: ['connect-src', 'img-src'], evidence: { file: 'apps/viewer/src/map/home-globe.ts', needle: 'https://s3.amazonaws.com/elevation-tiles-prod' }, why: 'terrain and bathymetry tiles (AWS Open Data terrarium)' },
  { origin: 'https://gibs.earthdata.nasa.gov', directives: ['connect-src', 'img-src'], evidence: { file: 'apps/viewer/src/core/daily-imagery.ts', needle: 'https://gibs.earthdata.nasa.gov/wmts' }, why: 'NASA GIBS night lights and daily imagery' },
  { origin: 'https://earthquake.usgs.gov', directives: ['connect-src'], evidence: { file: 'apps/viewer/src/core/quakes.ts', needle: 'https://earthquake.usgs.gov' }, why: 'earthquake feed and query' },
  { origin: 'https://api.open-meteo.com', directives: ['connect-src'], evidence: { file: 'apps/viewer/src/core/wind.ts', needle: 'https://api.open-meteo.com/v1/forecast' }, why: 'wind of the global view (tier B, public profile only)' },
  { origin: 'https://en.wikipedia.org', directives: ['connect-src'], evidence: { file: 'apps/viewer/src/core/wiki.ts', needle: '.wikipedia.org/w/api.php' }, why: 'place card: geosearch and summary, English' },
  { origin: 'https://ro.wikipedia.org', directives: ['connect-src'], evidence: { file: 'apps/viewer/src/core/wiki.ts', needle: '.wikipedia.org/api/rest_v1' }, why: 'place card: geosearch and summary, Romanian' },
  { origin: 'https://www.wikidata.org', directives: ['connect-src'], evidence: { file: 'apps/viewer/src/core/wiki.ts', needle: 'https://www.wikidata.org/wiki/Special:EntityData' }, why: 'place card: the entity' },
  { origin: 'https://commons.wikimedia.org', directives: ['connect-src'], evidence: { file: 'apps/viewer/src/core/wiki.ts', needle: 'https://commons.wikimedia.org/w/api.php' }, why: 'place card: photo metadata' },
  { origin: 'https://upload.wikimedia.org', directives: ['img-src'], evidence: { file: 'apps/viewer/src/core/wiki.ts', needle: 'thumburl' }, why: 'place card: the photo itself (its address is the thumburl the Commons answer gives; the host is Wikimedia\'s image server)' },
];

export interface HeaderEnv {
  dataBase?: string; liveProxy?: string;
  /** more origins, comma separated (a custom tile host, a second data host) */ extra?: string;
  /** more origins that are only called (fetch, sendBeacon), comma separated: connect-src only. */ extraConnect?: string;
  /** VITE_ACCOUNTS_URL, the accounts service the account screens call (fetch with credentials): connect-src only. */
  accounts?: string;
  /** VITE_VITALS_URL, where the page's vitals go (navigator.sendBeacon): connect-src only. */
  vitals?: string;
  /** VITE_BASEMAP_BASE, our copy of the base map (styles, glyphs, sprites, the planet PMTiles). Set: its origin is in
   *  connect-src and img-src and OpenFreeMap's own host leaves the CSP (a request left toward it shows as a violation). */
  basemap?: string;
  /** VITE_TURNSTILE_SITE, the Turnstile site key. Set: Cloudflare's widget script and its frame are allowed. */
  turnstile?: string;
}
const TURNSTILE_ORIGIN = 'https://challenges.cloudflare.com';
const OFM_ORIGIN = 'https://tiles.openfreemap.org';
const originOf = (u: string | undefined): string | null => { try { const x = new URL(u ?? ''); return x.protocol === 'https:' || x.protocol === 'http:' ? x.origin : null; } catch { return null; } };

const listed = (list: string | undefined) => (list ?? '').split(',').map((s) => originOf(s.trim()));

/** The CSP of the app's page, from the table and the build's own hosts. `frameAncestors`: who may frame it (the embed is the app in an iframe). */
export function appCsp(env: HeaderEnv, frameAncestors: string): string {
  const own = [originOf(env.dataBase), originOf(env.liveProxy), originOf(env.basemap), ...listed(env.extra)].filter((x): x is string => !!x);
  // the accounts service and the vitals endpoint are only called (fetch / sendBeacon), never shown as images
  const calls = [originOf(env.accounts), originOf(env.vitals), ...listed(env.extraConnect)].filter((x): x is string => !!x);
  const per = (d: Directive) => [...new Set([...own, ...(d === 'connect-src' ? calls : []), ...CSP_ORIGINS.filter((o) => o.directives.includes(d) && !(originOf(env.basemap) && o.origin === OFM_ORIGIN)).map((o) => o.origin)])];
  const dirs: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': ["'self'", "'wasm-unsafe-eval'", ...(env.turnstile ? [TURNSTILE_ORIGIN] : [])],
    ...(env.turnstile ? { 'frame-src': [TURNSTILE_ORIGIN] } : {}),
    'worker-src': ["'self'", 'blob:'],
    'child-src': ['blob:'],
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:', ...per('img-src')],
    'font-src': ["'self'"],
    'connect-src': ["'self'", ...per('connect-src')],
    'media-src': ["'self'", 'blob:'],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': [frameAncestors],
  };
  return Object.entries(dirs).map(([k, v]) => `${k} ${v.join(' ')}`).join('; ');
}
/** The static pages with no script: nothing loads at all. */
export const STATIC_CSP = "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const HSTS = 'max-age=31536000';
const PERMISSIONS = 'geolocation=(self), xr-spatial-tracking=(self), camera=(), microphone=(), payment=(), usb=()';

export function buildHeaders(env: HeaderEnv = {}): string {
  const app = appCsp(env, '*'), about = appCsp(env, "'none'");
  const note = (s: string) => `# ${s}`;
  return [
    note('Security headers of the app (generated by scripts/headers.ts; do not edit by hand).'),
    note('CSP is Report-Only: read the violations in the browser console for a week, then rename the header to Content-Security-Policy.'),
    note(`data host: ${originOf(env.dataBase) ?? 'none set (VITE_DATA_BASE empty: data comes from this origin)'}; live proxy: ${originOf(env.liveProxy) ?? 'none set (VITE_LIVE_PROXY_URL empty)'}`),
    note(`base map: ${originOf(env.basemap) ?? 'OpenFreeMap (VITE_BASEMAP_BASE empty)'}`),
    note(`accounts: ${originOf(env.accounts) ?? 'none (VITE_ACCOUNTS_URL empty)'}; vitals: ${originOf(env.vitals) ?? 'none (VITE_VITALS_URL empty)'}`),
    '/*',
    `  Strict-Transport-Security: ${HSTS}`,
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    `  Permissions-Policy: ${PERMISSIONS}`,
    '',
    note('The map page and its embed (an iframe of it): framing allowed.'),
    '/',
    `  Content-Security-Policy-Report-Only: ${app}`,
    '/index.html',
    `  Content-Security-Policy-Report-Only: ${app}`,
    '',
    note('"How it is made": scripts of its own, never framed.'),
    '/about.html',
    `  Content-Security-Policy-Report-Only: ${about}`,
    '',
    note('Static text pages: no script, never framed.'),
    ...['/privacy.html', '/accessibility.html', '/terms.html'].flatMap((p) => [p, `  Content-Security-Policy-Report-Only: ${STATIC_CSP}`]),
    '',
  ].join('\n');
}

export function securityHeaders(): Plugin {
  let outDir = 'dist';
  let env: HeaderEnv = {};
  return {
    name: 'security-headers',
    apply: 'build',
    configResolved(c) {
      outDir = c.build.outDir;
      const e = c.env as Record<string, string | undefined>;
      env = { dataBase: e.VITE_DATA_BASE, liveProxy: e.VITE_LIVE_PROXY_URL, extra: process.env.HEADERS_EXTRA_ORIGINS, extraConnect: process.env.HEADERS_EXTRA_CONNECT, accounts: e.VITE_ACCOUNTS_URL, vitals: e.VITE_VITALS_URL, turnstile: e.VITE_TURNSTILE_SITE, basemap: e.VITE_BASEMAP_BASE };
    },
    closeBundle() { writeFileSync(join(outDir, '_headers'), buildHeaders(env)); },
  };
}
