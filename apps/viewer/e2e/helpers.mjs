// Shared by the browser checks (e2e/*.e2e.mjs): no outside network, axe at WCAG 2.2 AA, the results kept for the report.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

export const APP_PORT = Number(process.env.E2E_APP_PORT || 5460);
export const HOST_PORT = Number(process.env.E2E_HOST_PORT || 5461);
export const APP = `http://127.0.0.1:${APP_PORT}`;
export const HOST = `http://127.0.0.1:${HOST_PORT}`;
/** E2E_LIVE=1 lets the basemap's outside requests through (a local measurement only; CI and the default run stay offline). */
export const LIVE = process.env.E2E_LIVE === '1';
export const OUT_DIR = join(import.meta.dirname, '.out');

/** The basemap's style as a plain background (the same stand-in as scripts/stand-in-browser.mjs), so no test needs the network. */
// It names the real basemap's credits in its one (empty) source, so the attribution line is there to check.
const STAND_IN_STYLE = { version: 8, name: 'stand-in', sources: { 'stand-in': { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, attribution: 'OpenFreeMap © OpenMapTiles Data from OpenStreetMap (stand-in)' } }, layers: [{ id: 'stand-in-background', type: 'background', paint: { 'background-color': '#0b1220' } }, { id: 'stand-in-credit', type: 'fill', source: 'stand-in', paint: { 'fill-opacity': 0 } }] };

/** Every request that is not to the two local servers: a style gets the stand-in, the rest is refused. Returns the
 *  set of outside hosts asked for. */
export async function offline(context) {
  const outside = new Set();
  if (LIVE) return outside;
  await context.route((url) => !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(url.href) && !url.href.startsWith('data:') && !url.href.startsWith('blob:'), (route) => {
    const u = new URL(route.request().url());
    outside.add(u.host);
    if (/\/styles?\//.test(u.pathname) || u.pathname.endsWith('style.json')) return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(STAND_IN_STYLE) });
    return route.abort('blockedbyclient');
  });
  return outside;
}

/** The first-run tour marked as seen (core/ui-simple / FirstRunTour `od-tour-done`), for the views that are not the tour. */
export const TOUR_SEEN = () => { try { localStorage.setItem('od-tour-done', '1'); } catch { /* blocked storage */ } };

/** Waits for the map to settle (<html data-map-idle="1">, map/MapView.tsx); on a slow software GL, at most `ms`. */
export async function mapIdle(page, ms = 45000) {
  await page.waitForFunction(() => document.documentElement.dataset.mapIdle === '1', null, { timeout: ms, polling: 250 }).catch(() => {});
}

const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
export const WCAG22AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** axe on the page at WCAG 2.2 AA (the map's canvas left out: its content is the data list's, checked as DOM). */
export async function axe(page, tags = WCAG22AA) {
  if (!(await page.evaluate(() => !!window.axe))) await page.addScriptTag({ content: axeSource });
  return page.evaluate(async (tags) => {
    const r = await window.axe.run(document, { exclude: [['.maplibregl-canvas']], runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] });
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length, targets: v.nodes.slice(0, 3).map((n) => n.target.join(' ')), why: (v.nodes[0]?.failureSummary ?? '').split('\n').slice(1, 3).join(' ').slice(0, 240) }));
  }, tags);
}

/** Appends a record to e2e/.out/<file>.json (read by the report). */
export function record(file, entry) {
  mkdirSync(OUT_DIR, { recursive: true });
  const path = join(OUT_DIR, `${file}.json`);
  const all = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : [];
  all.push({ ...entry, at: new Date().toISOString() });
  writeFileSync(path, JSON.stringify(all, null, 2));
}

export const blocking = (violations) => violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
export const say = (view, vs) => `${blocking(vs).length ? 'FAIL' : 'ok  '} ${view}: ${vs.length} violation(s), ${blocking(vs).length} serious or critical\n${vs.map((v) => `     [${v.impact}] ${v.id}: ${v.help} (${v.nodes}) ${v.targets.join(' | ')}`).join('\n')}`;
