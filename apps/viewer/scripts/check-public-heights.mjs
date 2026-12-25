// The public gate of the height licence switches (check-public-heights-lib.mjs says what and why). node
// scripts/check-public-heights.mjs data folder: PUBLIC_DATA_DIR, else <repo>/data FAIL (exit 1) when a data
// manifest counts heights from a step whose switch is off, or when there is no data folder (a gate that cannot read
// the data does not pass).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { heightLicenceProblems, offSteps, readDataManifests } from './check-public-heights-lib.mjs';

const root = resolve(import.meta.dirname, '../../..');
const switches = JSON.parse(readFileSync(resolve(import.meta.dirname, '../src/core/licence-switches.json'), 'utf8'));
const dataDir = resolve(process.env.PUBLIC_DATA_DIR || resolve(root, 'data'));
let manifests;
try { manifests = readDataManifests(dataDir); } catch (e) { console.log(`FAIL  height licences: ${e.message}`); process.exit(1); }
const problems = heightLicenceProblems(manifests, switches);
const off = offSteps(switches);
if (problems.length) {
  console.log(`FAIL  height licences (${dataDir}; off: ${off.join(', ') || 'none'}):`);
  for (const p of problems) console.log(`  - ${p}`);
  process.exit(1);
}
console.log(`PASS  height licences: ${Object.keys(manifests).length} data manifests in ${dataDir}, no height from a switched-off step (off: ${off.join(', ') || 'none'})`);
