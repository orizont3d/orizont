// The "date on screen" gate (check-public-dates-lib.mjs says what and why). node scripts/check-public-dates.mjs
// [--strict] data folder: PUBLIC_DATA_DIR, else <repo>/data; day: OD_TODAY (YYYY-MM-DD), else today REPORT mode
// (default): lists the hits, exit 0. --strict: exit 1 on any hit. A missing input is always exit 1. Check:public runs
// it --strict. The hits looked at and kept are in check-public-dates-exceptions.json (missing list, or an exception
// that matches nothing any more: exit 1).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { applyExceptions, scanPublished } from './check-public-dates-lib.mjs';

const root = resolve(import.meta.dirname, '../../..');
const strict = process.argv.includes('--strict');
const today = process.env.OD_TODAY || new Date().toISOString().slice(0, 10);
const dataDir = resolve(process.env.PUBLIC_DATA_DIR || resolve(root, 'data'));
let res;
try {
  const list = JSON.parse(readFileSync(resolve(import.meta.dirname, 'published-stories.json'), 'utf8')).stories;
  res = scanPublished(Object.keys(list ?? {}), resolve(root, 'stories'), dataDir, today);
  const kept = applyExceptions(res.hits, JSON.parse(readFileSync(resolve(import.meta.dirname, 'check-public-dates-exceptions.json'), 'utf8')).exceptions);
  if (kept.stale.length) {
    console.log(`FAIL  dates on screen: ${kept.stale.length} exception(s) in check-public-dates-exceptions.json match no hit any more (the text changed or the hit is gone: take them out)`);
    for (const e of kept.stale) console.log(`  - ${e.id} ${e.path}: ${JSON.stringify(e.text)}`);
    process.exit(1);
  }
  res = { ...res, hits: kept.hits, excepted: kept.excepted.length };
} catch (e) { console.log(`FAIL  dates on screen: ${e.message}`); process.exit(1); }
if (res.hits.length) {
  console.log(`${strict ? 'FAIL' : 'REPORT'}  dates on screen (${today}): ${res.hits.length} hit(s) in ${new Set(res.hits.map((h) => h.id)).size} of ${res.stories} published stories${strict ? '' : ' (report mode: the wording is not decided, exit 0)'}`);
  for (const h of res.hits) console.log(`  - ${h.id}.json:${h.line} ${h.path}: ${h.kind}, ${h.detail}`);
  process.exit(strict ? 1 : 0);
}
console.log(`PASS  dates on screen (${today}): ${res.stories} published stories, no time word next to a figure older than 7 days, no running legal term${res.excepted ? ` (${res.excepted} looked at and kept: check-public-dates-exceptions.json)` : ''}`);
