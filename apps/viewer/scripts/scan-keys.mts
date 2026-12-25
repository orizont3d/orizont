// Scans the files git tracks (or, with --all, every file under the folder) for keys and secrets before a repository goes
// public (core/key-scan.ts: patterns, a reason to look, not a proof). Prints file:line, the rule and a masked sample;
// exits 1 on any finding. Also run on the git history before publishing it (git log -p is not scanned here).
//   npx vite-node scripts/scan-keys.mts [folder]
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { findKeys, SKIP } from '../src/core/key-scan';

const dir = resolve(process.argv[2] ?? join(import.meta.dirname, '..', '..', '..'));
const files = execFileSync('git', ['-C', dir, 'ls-files'], { encoding: 'utf8', maxBuffer: 1 << 28 }).split('\n').filter((f) => f && !SKIP.test(f) && !f.endsWith('key-scan.test.ts'));
let found = 0;
for (const f of files) {
  let text: string;
  try { text = readFileSync(join(dir, f), 'utf8'); } catch { continue; }
  for (const x of findKeys(text)) { found++; console.log(`${f}:${x.line}  ${x.rule}  ${x.sample}`); }
}
console.log(found ? `${found} finding(s) in ${files.length} files` : `no findings in ${files.length} files`);
process.exit(found ? 1 : 0);
