// Fails if any installed package is not under an OSI-approved open-source license.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lockView, LOCK_FILE } from '../../../tools/monorepo/lock-view.mjs';

// Zlib: permissive, OSI-approved, no attribution clause beyond the notice.
const ALLOWED = new Set(['MIT', 'ISC', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'MPL-2.0', 'Zlib', '(MIT OR Apache-2.0)']);

// A development tool under the AGPL (Theatre Studio), run on the dev server only and never in a build
// (scripts/check-no-studio.mjs fails the build if any of it reaches dist/).
const DEV_ONLY = { '@theatre/studio': 'AGPL-3.0-only' };

// Packages that ship a LICENSE file but forgot the field in package.json (checked by hand).
const KNOWN = { suncalc: 'BSD-2-Clause', 'webgl-constants': 'MIT' /* LICENSE file, not in package.json */ };

// The one reader of the lock file (tools/monorepo/lock-view.mjs); the folder is the working directory, as before.
const entries = lockView(join(process.cwd(), LOCK_FILE), { required: true }).all();
const bad = [];
for (const e of entries) {
  let license = e.license;
  if (!license) {
    try { license = JSON.parse(readFileSync(join(e.dir(process.cwd()), 'package.json'), 'utf8')).license; } catch { /* not installed */ }
  }
  if (typeof license === 'object') license = license?.type;
  if (!license) license = KNOWN[e.name];
  if (DEV_ONLY[e.name] === license) continue;
  if (!ALLOWED.has(license)) bad.push(`${e.name}: ${license ?? 'unknown'}`);
}

if (bad.length) {
  console.error('Packages without an allowed open-source license:\n' + bad.join('\n'));
  process.exit(1);
}
console.log(`licenses ok (${entries.length} packages)`);
