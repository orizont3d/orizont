// The proof that `npm run check:public` passed, which deploy-viewer.mjs requires before anything else. node
// scripts/check-public-pass.mjs clear first step of check:public: removes an old proof node
// scripts/check-public-pass.mjs write dist-public last step of check:public (reached only when every step passed) The
// proof (apps/viewer/.check-public-pass.json, not tracked) carries the full HEAD sha, the build stamp of dist-public's
// index.html and the file count and size. A run with OD_LOCAL_CHECK=1 (a local, non-launch check) writes NO proof, so
// a local check can never unlock a deploy. A dirty tree writes none either.
import { existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const PASS_FILE = resolve(import.meta.dirname, '..', '.check-public-pass.json');

export const git = (repo, ...args) => { const r = spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : null; };
/** HEAD (full sha) and whether tracked files are modified. head is null outside a repository. */
export function headState(repo) { const head = git(repo, 'rev-parse', 'HEAD');
  const dirty = git(repo, 'status', '--short', '--untracked-files=no', '--', ':(top)'); return { head, dirty: head === null || dirty === null ? true : dirty !== '' }; }
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
export const buildStampOf = (html) => /<meta\s+name="build"\s+content="([^"]*)"/i.exec(html)?.[1] ?? null;
/** What identifies a build folder: the stamp of its index.html, how many files, how many bytes. */
export function distIdentity(dist) {
  const files = walk(dist);
  return { stamp: buildStampOf(readFileSync(join(dist, 'index.html'), 'utf8')), files: files.length, bytes: files.reduce((n, f) => n + statSync(f).size, 0) };
}

/** Null when it is, else the problem. Pure. */
export function stampProblem(stamp, head) {
  if (!head) return 'not a git checkout: HEAD is unknown';
  if (!stamp || stamp === 'unknown') return 'the build has no commit stamp (<meta name="build">): run build:public again';
  if (stamp.endsWith('-dirty')) return `the build was made from a tree with uncommitted changes (${stamp}): commit, then run build:public again`;
  if (stamp.length < 7 || !head.startsWith(stamp)) return `the build is from ${stamp}, HEAD is ${head.slice(0, 9)}: run build:public again`;
  return null;
}

/** The problems that stop a deploy: [] when the proof exists, carries this HEAD and describes this folder, a build of
 *  this HEAD. Pure. */
export function passProblems(pass, { head, dirty, dist }) {
  if (!pass) return ['check:public has not passed on this checkout (no proof, .check-public-pass.json): run `npm run check:public` first, with the launch variables'];
  const out = [];
  if (head === null) out.push('not a git checkout: HEAD is unknown');
  else if (pass.sha !== head) out.push(`check:public passed on ${String(pass.sha).slice(0, 9)}, HEAD is ${head.slice(0, 9)}: run it again`);
  if (dirty) out.push('the working tree has uncommitted changes to tracked files');
  if (pass.dist !== dist.path) out.push(`check:public passed on ${pass.dist}, not on ${dist.path}`);
  else if (pass.stamp !== dist.stamp || pass.files !== dist.files || pass.bytes !== dist.bytes) out.push('the build folder changed after check:public passed (stamp, file count or size differ): run it again');
  const st = head === null ? null : stampProblem(dist.stamp, head);
  if (st) out.push(st);
  return out;
}

export function readPass(file = PASS_FILE) { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } }

function main() {
  const [cmd, distArg] = process.argv.slice(2);
  if (cmd === 'clear') { rmSync(PASS_FILE, { force: true }); return 0; }
  if (cmd !== 'write') { console.error('usage: check-public-pass.mjs clear | write <dist>'); return 2; }
  rmSync(PASS_FILE, { force: true });
  if (process.env.OD_LOCAL_CHECK === '1') { console.log('pass: no proof written (OD_LOCAL_CHECK=1: a local check never unlocks a deploy)'); return 0; }
  const dist = resolve(distArg ?? 'dist-public');
  if (!existsSync(join(dist, 'index.html'))) { console.error(`pass: FAIL, no ${dist}/index.html`); return 1; }
  const { head, dirty } = headState(import.meta.dirname);
  if (!head || dirty) { console.error('pass: FAIL, no clean git HEAD: nothing to attach the proof to'); return 1; }
  const id = distIdentity(dist);
  const st = stampProblem(id.stamp, head);
  if (st) { console.error(`pass: FAIL, ${st}`); return 1; }
  writeFileSync(PASS_FILE, `${JSON.stringify({ sha: head, dist, ...id, at: new Date().toISOString() }, null, 1)}\n`);
  console.log(`pass: check:public passed on ${head.slice(0, 9)} (${id.stamp}); deploy-viewer may run`);
  return 0;
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) process.exit(main());
