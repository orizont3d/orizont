// The link previews of the public build. With SITE_URL (the launch build: `SITE_URL=https://... npm run build:public`,
// then this check with the same variable), FAIL (exit 1) unless the start page and every story page (zi/<id>/ and
// zi/<id>/en/) carry og:image with an absolute address on that site, and robots.txt and sitemap.xml exist. A local,
// non-launch check opts out on purpose with OD_LOCAL_CHECK=1: then it prints a loud SKIP and exits 0 (the build writes
// no preview without SITE_URL, by design: the address is never invented, scripts/seo-app.ts). node
// scripts/check-public-og.mjs dist-public
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export function ogImages(html) { return [...html.matchAll(/<meta property="og:image" content="([^"]+)"/g)].map((m) => m[1]); }

/** The problems of one build folder for one site origin: a list of strings, empty when every page has its preview. */
export function ogProblems(dist, origin) {
  const out = [];
  const check = (rel) => {
    const f = join(dist, rel);
    if (!existsSync(f)) { out.push(`${rel}: missing`); return; }
    const imgs = ogImages(readFileSync(f, 'utf8'));
    if (!imgs.length) out.push(`${rel}: no og:image`);
    else if (!imgs.every((u) => u.startsWith(`${origin}/`))) out.push(`${rel}: og:image not on ${origin}: ${imgs.join(' ')}`);
  };
  check('index.html');
  const zi = join(dist, 'zi');
  const ids = existsSync(zi) ? readdirSync(zi, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== 'recap').map((d) => d.name) : [];
  if (!ids.length) out.push('zi/: no story pages');
  for (const id of ids) { check(`zi/${id}/index.html`); check(`zi/${id}/en/index.html`); }
  for (const f of ['robots.txt', 'sitemap.xml']) if (!existsSync(join(dist, f))) out.push(`${f}: missing`);
  return { pages: 1 + ids.length * 2, problems: out };
}

/** 0 = PASS or the declared local SKIP, 1 = FAIL, for a build folder, the environment and a logger. */
export function run(distArg, env = process.env, log = { out: console.log, err: console.error }) {
  const dist = resolve(distArg ?? 'dist-public');
  let origin = null;
  try { origin = env.SITE_URL ? new URL(env.SITE_URL).origin : null; } catch { origin = null; }
  if (!origin) {
    if (env.OD_LOCAL_CHECK === '1') { log.out('og: SKIP (OD_LOCAL_CHECK=1) *** NOT A LAUNCH CHECK: no SITE_URL, so link previews were NOT checked ***'); return 0; }
    log.err(`og: FAIL, SITE_URL is ${env.SITE_URL ? `not a valid address (${env.SITE_URL})` : 'unset'}: the launch build is made and checked with it; for a local non-launch check set OD_LOCAL_CHECK=1`);
    return 1;
  }
  const { pages, problems } = ogProblems(dist, origin);
  if (problems.length) { log.err(`og: FAIL on ${origin}\n  ${problems.slice(0, 20).join('\n  ')}${problems.length > 20 ? `\n  ... ${problems.length - 20} more` : ''}`); return 1; }
  log.out(`og: PASS, og:image on ${pages} pages (the start page and every story page, ro + en), robots.txt and sitemap.xml, on ${origin}`);
  return 0;
}

// the guard compares file URLs, so a path with a space or another encoded character still runs
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) process.exit(run(process.argv[2]));
