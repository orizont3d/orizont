import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, globSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, extname } from 'node:path';
import { pathToFileURL } from 'node:url';

const dist = resolve(process.argv[2] ?? 'dist-public');
if (!existsSync(join(dist, 'index.html'))) { console.error(`no ${dist}/index.html: build first`); process.exit(2); }
const first = (pats) => pats.flatMap((p) => globSync(p)).sort().at(-1);
const chrome = process.env.CHROME_PATH || first([join(homedir(), '.cache/puppeteer/chrome/linux-*/chrome-linux64/chrome')]) || '/usr/bin/google-chrome';
const core = process.env.PUPPETEER_CORE || first([join(homedir(), '.npm/_npx/*/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')]);
if (!core) { console.error('puppeteer-core not found; set PUPPETEER_CORE'); process.exit(2); }
const puppeteer = (await import(pathToFileURL(core).href)).default;

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const server = createServer((req, res) => {
  let p = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
  if (!existsSync(p)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': types[extname(p)] ?? 'application/octet-stream' });
  res.end(readFileSync(p));
}).listen(0);
// a second argument: the path the page opens at
const url = `http://127.0.0.1:${server.address().port}/${process.argv[3] ?? ''}`;

// The start page and every static page the build ships (about.html threw on a credit without a link)
const PAGES = ['', ...['about.html', 'privacy.html', 'accessibility.html', 'terms.html'].filter((f) => existsSync(join(dist, f)))];
const errors = [];
const browser = await puppeteer.launch({ executablePath: chrome, headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  for (const path of PAGES) {
    const name = path || 'the start page';
    const page = await browser.newPage();
    page.on('pageerror', (e) => errors.push(`${name}: pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${name}: console: ${m.text()}`); });
    await page.goto(url + path, { waitUntil: 'networkidle2', timeout: 60000 });
    await new Promise((r) => setTimeout(r, path ? 1500 : 4000));
    const painted = await page.evaluate(() => (document.getElementById('root')?.childElementCount ?? document.body.childElementCount) > 0);
    if (!painted) errors.push(`${name}: the page rendered nothing (empty root)`);
    await page.close();
  }
  // EXPECT_ACCOUNTS=1, for a build made with VITE_ACCOUNTS_URL: the start page with NO flag must show the "Sign in"
  // button, and so must ?f=conturi,google. Without EXPECT_ACCOUNTS (the default public build, no VITE_ACCOUNTS_URL):
  // no "Sign in" button, with no flag or with ?f=conturi.
  const signInShown = async (query) => {
    const page = await browser.newPage();
    await page.goto(url + query, { waitUntil: 'networkidle2', timeout: 60000 });
    await new Promise((r) => setTimeout(r, 4000));
    const found = await page.evaluate(() => [...document.querySelectorAll('button, a')].some((b) => /^\s*(Sign in|Conecteaz\S*)\s*$/i.test(b.textContent ?? '') || /^(Sign in|Conecteaz\S*)$/i.test(b.getAttribute('aria-label') ?? '')));
    await page.close();
    return found;
  };
  const expectAccounts = process.env.EXPECT_ACCOUNTS === '1';
  for (const query of expectAccounts ? ['', '?f=conturi,google'] : ['', '?f=conturi']) {
    const name = query ? `the start page with ${query}` : 'the start page with no flag';
    const found = await signInShown(query);
    if (found !== expectAccounts) errors.push(`${name}: ${expectAccounts ? 'no "Sign in" button (EXPECT_ACCOUNTS=1)' : 'a "Sign in" button in a build without VITE_ACCOUNTS_URL'}`);
    else console.log(`PASS  ${name}: ${expectAccounts ? 'shows' : 'no'} Sign in button`);
  }
  // The dialog takes everything from GET /auth/providers, asked when "Sign in" is pressed. The service is another
  // origin, so its two answers are stood in for here (request interception, with the CORS headers a credentialed call
  // needs), once per mode: /auth/providers as that mode answers, /auth/me "not signed in". No flag in the link.
  // R-AUTH-1: no request to the service before the press.
  const MODES = {
    off: { body: { mode: 'off', google: false, passwordSignup: false, mail: false }, closed: true, google: false, signUp: false, forgot: false },
    google: { body: { mode: 'google', google: true, passwordSignup: false, mail: false }, closed: false, google: true, signUp: false, forgot: false },
    full: { body: { mode: 'full', google: true, passwordSignup: true, mail: true }, closed: false, google: true, signUp: true, forgot: true },
  };
  if (expectAccounts) for (const [mode, want] of Object.entries(MODES)) {
    const page = await browser.newPage();
    const origin = new URL(url).origin;
    const asked = [];
    await page.setRequestInterception(true);
    page.on('request', (r) => {
      const u = new URL(r.url());
      if (u.origin === origin || !/^\/auth\/(providers|me)$/.test(u.pathname)) { void r.continue(); return; }
      if (r.method() !== 'OPTIONS') asked.push(u.pathname);
      const cors = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type' };
      if (r.method() === 'OPTIONS') { void r.respond({ status: 204, headers: cors }); return; }
      if (u.pathname === '/auth/providers') { void r.respond({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(want.body) }); return; }
      void r.respond({ status: 401, headers: cors, contentType: 'application/json', body: JSON.stringify({ error: 'not signed in', code: 'auth' }) });
    });
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
    await new Promise((r) => setTimeout(r, 4000));
    const name = `mode ${mode}`;
    if (asked.length) errors.push(`${name}: the page asked the accounts service before "Sign in" was pressed (${asked.join(', ')}; R-AUTH-1)`);
    else console.log(`PASS  ${name}: no request to the accounts service before "Sign in" is pressed`);
    const clicked = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^\s*Sign in\s*$/i.test(x.textContent ?? '') || /^Sign in$/i.test(x.getAttribute('aria-label') ?? '')); b?.click(); return !!b; });
    if (!clicked) { errors.push(`${name}: no "Sign in" button to press`); await page.close(); continue; }
    await page.waitForFunction((m) => (m === 'off' ? /Sign-in is closed for now\./.test(document.querySelector('dialog')?.textContent ?? '') : !!document.querySelector('button.od-acc-google')),
      { timeout: 15000 }, mode).catch(() => null);
    const seen = await page.evaluate(() => {
      const d = document.querySelector('dialog');
      const texts = [...(d?.querySelectorAll('button') ?? [])].map((b) => b.textContent ?? '');
      return { closed: /Sign-in is closed for now\./.test(d?.textContent ?? ''), inputs: d?.querySelectorAll('input').length ?? 0,
        google: !!d?.querySelector('button.od-acc-google'), signUp: texts.some((t) => /Create an account/.test(t)), forgot: texts.some((t) => /Forgot password/.test(t)) };
    });
    const bad = [];
    if (seen.closed !== want.closed) bad.push(want.closed ? 'no "Sign-in is closed for now."' : '"Sign-in is closed for now." shown');
    if (want.closed && seen.inputs) bad.push(`${seen.inputs} fields to fill`);
    if (seen.google !== want.google) bad.push(want.google ? 'no "Sign in with Google"' : '"Sign in with Google" shown');
    if (seen.signUp !== want.signUp) bad.push(want.signUp ? 'no "Create an account"' : '"Create an account" shown');
    if (seen.forgot !== want.forgot) bad.push(want.forgot ? 'no "Forgot password?"' : '"Forgot password?" shown');
    if (bad.length) errors.push(`the sign-in dialog in ${name} (/auth/providers ${JSON.stringify(want.body)}): ${bad.join('; ')}`);
    else console.log(`PASS  the sign-in dialog in ${name}: ${want.closed ? '"Sign-in is closed for now.", no field' : `Google ${want.google ? 'yes' : 'no'}, Create an account ${want.signUp ? 'yes' : 'no'}, Forgot password ${want.forgot ? 'yes' : 'no'}`}`);
    await page.close();
  }
} finally { await browser.close(); server.close(); }
// data from the data host is not this check's subject (offline runs): network failures to it are listed, not failed
const net = errors.filter((e) => /Failed to load resource|net::ERR_|Failed to fetch|data unavailable: https?:/.test(e));
const real = errors.filter((e) => !net.includes(e));
for (const e of net) console.log(`NOTE  ${e}`);
for (const e of real) console.log(`FAIL  ${e}`);
if (!real.length) console.log(`PASS  ${PAGES.map((p) => p || 'start page').join(', ')} load without a page or console error`);
process.exit(real.length ? 1 : 0);
