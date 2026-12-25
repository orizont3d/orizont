// The one reader of the package manager's lock file. Every tool that needs the list of installed packages (the license
// gate, the attribution and notices of the public export, the public sync) asks this module, so a later switch from npm
// to pnpm changes this file and nothing else.
//
//   const view = lockView('apps/viewer/package-lock.json');   // by file name: .json is npm, .yaml is pnpm
//   view.all()            every package of the lock, in lock order (a package installed in two places is two entries)
//   view.production()     the entries not marked dev-only (what the export lists and the license gate reads)
//   view.production({ strict: true })   also drops `devOptional` (npm: needed only by dev tools, or by optional peers)
//   view.byNameVersion()  Map "name@version" -> [entries]; one key per distinct name and version
//   view.byName()         Map name -> the last entry of that name (the way `reachablePackages` folds nested versions)
//   entry: { name, version, license, dev, devOptional, optional, path, deps, dir(root) }
//     path     the install path as the lock names it (npm: "node_modules/a/node_modules/b"; pnpm: "name@version")
//     license  what the LOCK says, normalized to a string or null (the readers fall back to the installed package.json
//              through dir(), then to their own table of hand-checked licenses)
//     deps     names of dependencies, peerDependencies and optionalDependencies (for reachability)
//     dir(root)  the real directory of the package in an installed tree whose project folder is `root`
//
// Also here, because they name the lock file: LOCK_FILE, lockFileIn(dir), installCommand({ offline, fresh }).
//
// STATUS
//   npm lockfile v2/v3: read for real. Checked against apps/viewer/package-lock.json and films/ziua15/package-lock.json
//   (the license gate's numbers are unchanged).
//   pnpm-lock.yaml v9: FIXTURE LEVEL, NOT VERIFIED AGAINST A REAL PNPM INSTALL. It parses the subset of YAML that a
//   hand-written fixture needs (block maps, flow maps, quoted scalars; no lists, anchors or multi-line strings) and
//   is proved only by tools/monorepo/lock-view.test.mjs, where an npm fixture and a pnpm fixture describe the same
//   dependency tree and give the same production name@version set.
//   What is NOT known without a real pnpm install:
//     - whether lockfile v9 marks dev-only packages. This reader does not rely on a flag: it walks the snapshots from
//       the importer's dependencies and optionalDependencies, and calls everything else dev. Real lockfiles of other
//       pnpm versions may differ, and an importer with `devDependencies` that a production dependency also needs is
//       handled by the walk, not by a flag.
//     - peer dependency resolution. A snapshot key can carry a peer suffix, "name@1.0.0(peer@2.0.0)", and then the
//       same name@version exists on disk once per suffix. This reader strips the suffix for name and version and
//       keeps it in `path`; dir() points at the folder WITHOUT a suffix, which may not exist for such packages.
//     - the directory names under node_modules/.pnpm for scoped packages and for long keys (pnpm shortens and hashes
//       the longest ones). dir() uses "name@version" with "/" turned into "+", the common case.
//     - licenses: pnpm does not store them in the lock at all, so license is null for every pnpm entry and the
//       readers use the installed package.json (the same fallback they already have when the npm lock lacks one).
//     - several importers (a workspace with apps/viewer and packages/*): the walk starts from one importer, `.`
//       unless the lock has exactly one importer or `importer` is passed.
//     - the `optional` flag: taken from a snapshot's `optional: true`, as written in the fixture.
//   dev/optional of an npm entry are exactly the lock's flags; `devOptional` is npm only (false for pnpm).
//
// Offline; reads files, never runs a package manager.

import { readFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';

/** The lock file name of the package manager in use today. The one place to change it. */
export const LOCK_FILE = 'package-lock.json';

/** The lock file of a project folder (relative paths stay relative). */
export const lockFileIn = (dir) => (dir === '.' || dir === '' ? LOCK_FILE : `${dir.replace(/\/+$/, '')}/${LOCK_FILE}`);

/** The install command as [program, ...args]: a clean install from the lock (`offline`: from the local cache only), or `fresh` (no lock needed). */
export function installCommand({ offline = false, fresh = false } = {}) {
  if (fresh) return ['npm', 'install', '--no-audit', '--no-fund'];
  return ['npm', 'ci', ...(offline ? ['--offline'] : []), '--no-audit', '--no-fund'];
}

/** A license field in any of the forms npm has used: string, { type }, [{ type }]; null when there is none. */
export function normalizeLicense(raw) {
  if (raw == null) return null;
  if (typeof raw === 'object' && !Array.isArray(raw)) raw = raw.type ?? null;
  if (Array.isArray(raw)) raw = raw.map((x) => x.type ?? x).join(' OR ');
  return typeof raw === 'string' ? raw.trim() : null;
}

const NM = /.*node_modules\//;

function makeView(entries, baseDir) {
  const frozen = entries;
  const view = {
    baseDir,
    all: () => frozen.slice(),
    production: ({ strict = false } = {}) => frozen.filter((e) => !e.dev && !(strict && e.devOptional)),
    byNameVersion() {
      const m = new Map();
      for (const e of frozen) {
        const k = `${e.name}@${e.version}`;
        if (!m.has(k)) m.set(k, []);
        m.get(k).push(e);
      }
      return m;
    },
    byName() {
      const m = new Map();
      for (const e of frozen) m.set(e.name, e);
      return m;
    },
  };
  return view;
}

/** npm lockfile v2/v3 (the `packages` table) from a parsed object. */
export function npmLockView(lock, baseDir = '.') {
  const entries = [];
  for (const [path, meta] of Object.entries(lock?.packages ?? {})) {
    if (!path) continue; // the root project
    entries.push({
      name: path.replace(NM, ''),
      version: meta.version ?? '',
      license: normalizeLicense(meta.license),
      dev: Boolean(meta.dev),
      devOptional: Boolean(meta.devOptional),
      optional: Boolean(meta.optional),
      path,
      deps: Object.keys({ ...(meta.dependencies ?? {}), ...(meta.peerDependencies ?? {}), ...(meta.optionalDependencies ?? {}) }),
      dir: (root = baseDir) => join(root, path),
    });
  }
  return makeView(entries, baseDir);
}

// ---------------------------------------------------------------------------------------------------------------
// pnpm-lock.yaml v9, the subset a fixture needs (see STATUS).

function scalar(s) {
  s = s.trim();
  if ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'))) return s.slice(1, -1);
  if (s === 'true') return true;
  if (s === 'false') return false;
  return s;
}

/** Splits "a: 1, b: 2" at top-level commas (not inside braces or quotes). */
function splitTop(s) {
  const parts = [];
  let depth = 0, q = null, cur = '';
  for (const ch of s) {
    if (q) { if (ch === q) q = null; cur += ch; continue; }
    if (ch === "'" || ch === '"') { q = ch; cur += ch; continue; }
    if (ch === '{' || ch === '[') depth++;
    if (ch === '}' || ch === ']') depth--;
    if (ch === ',' && depth === 0) { parts.push(cur); cur = ''; continue; }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur);
  return parts;
}

/** "key: value" at the first colon that is outside quotes and followed by a space or the end (so "a@1(b@2)" and "@scope/x" keys survive). */
function splitKey(line) {
  let q = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === q) q = null; continue; }
    if (ch === "'" || ch === '"') { q = ch; continue; }
    if (ch === ':' && (i === line.length - 1 || line[i + 1] === ' ')) return [scalar(line.slice(0, i)), line.slice(i + 1).trim()];
  }
  throw new Error(`pnpm lock: cannot read the line "${line}"`);
}

function flow(s) {
  s = s.trim();
  if (s.startsWith('{') && s.endsWith('}')) {
    const o = {};
    for (const part of splitTop(s.slice(1, -1))) { const [k, v] = splitKey(part.trim()); o[k] = flow(v); }
    return o;
  }
  if (s.startsWith('[') && s.endsWith(']')) return splitTop(s.slice(1, -1)).map(flow);
  return scalar(s);
}

/** A block-map YAML document (comments and blank lines skipped) as nested objects. */
export function parsePnpmYaml(text) {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/\s+#.*$/, '')).filter((l) => l.trim() && !l.trim().startsWith('#'));
  let i = 0;
  const indent = (l) => l.length - l.trimStart().length;
  function block(ind) {
    const o = {};
    while (i < lines.length && indent(lines[i]) === ind) {
      const line = lines[i].trim();
      if (line.startsWith('- ')) throw new Error('pnpm lock: block lists are not supported by this reader');
      const [k, v] = splitKey(line);
      i++;
      if (v === '') o[k] = i < lines.length && indent(lines[i]) > ind ? block(indent(lines[i])) : {};
      else o[k] = flow(v);
    }
    if (i < lines.length && indent(lines[i]) > ind) throw new Error(`pnpm lock: unexpected indentation at "${lines[i].trim()}"`);
    return o;
  }
  return lines.length ? block(indent(lines[0])) : {};
}

/** "name@1.2.3(peer@4)" -> { name, version, suffix }; the version may be an alias ("npm:x@1") and is kept as written. */
function splitKeyVersion(key) {
  const at = key.indexOf('@', 1);
  const name = key.slice(0, at);
  let version = key.slice(at + 1), suffix = '';
  const p = version.indexOf('(');
  if (p >= 0) { suffix = version.slice(p); version = version.slice(0, p); }
  return { name, version, suffix };
}

/** pnpm-lock.yaml v9 from its text. FIXTURE LEVEL: see STATUS in the header. */
export function pnpmLockView(text, baseDir = '.', { importer } = {}) {
  const doc = parsePnpmYaml(text);
  if (!/^9(\.|$)/.test(String(doc.lockfileVersion ?? ''))) throw new Error(`pnpm lock: lockfile v9 expected, got ${doc.lockfileVersion}`);
  const packages = doc.packages ?? {};
  const snapshots = doc.snapshots ?? {};
  const importers = doc.importers ?? {};
  const names = Object.keys(importers);
  const imp = importers[importer ?? (names.length === 1 ? names[0] : '.')] ?? {};

  // The walk: production = reachable from the importer's dependencies and optionalDependencies.
  const snapKey = (name, version) => (snapshots[`${name}@${version}`] ? `${name}@${version}` : Object.keys(snapshots).find((k) => k.startsWith(`${name}@${version.split('(')[0]}`)));
  const prod = new Set();
  const stack = [];
  for (const section of ['dependencies', 'optionalDependencies']) for (const [n, d] of Object.entries(imp[section] ?? {})) stack.push([n, typeof d === 'object' ? d.version : d]);
  while (stack.length) {
    const [n, v] = stack.pop();
    const k = snapKey(n, v);
    if (!k || prod.has(k)) continue;
    prod.add(k);
    for (const section of ['dependencies', 'optionalDependencies']) for (const [dn, dv] of Object.entries(snapshots[k]?.[section] ?? {})) stack.push([dn, dv]);
  }
  const prodPkg = new Set([...prod].map((k) => { const { name, version } = splitKeyVersion(k); return `${name}@${version}`; }));

  const entries = [];
  for (const key of Object.keys(packages)) {
    const { name, version } = splitKeyVersion(key);
    const snap = snapshots[key] ?? snapshots[Object.keys(snapshots).find((k) => k.startsWith(`${key}(`)) ?? ''] ?? {};
    entries.push({
      name,
      version,
      license: null,
      dev: !prodPkg.has(key),
      devOptional: false,
      optional: snap.optional === true,
      path: key,
      deps: Object.keys({ ...(snap.dependencies ?? {}), ...(snap.optionalDependencies ?? {}), ...(packages[key]?.peerDependencies ?? {}) }),
      dir: (root = baseDir) => join(root, 'node_modules', '.pnpm', `${name.replace('/', '+')}@${version}`, 'node_modules', name),
    });
  }
  return makeView(entries, baseDir);
}

/**
 * The view of a lock file; the format follows the extension (.json npm, .yaml or .yml pnpm). A missing or unreadable file
 * is an empty view, unless `required` is set: then the error is thrown (what a plain JSON.parse(readFileSync()) did).
 */
export function lockView(lockPath, { required = false, importer } = {}) {
  const base = dirname(lockPath);
  let text;
  try { text = readFileSync(lockPath, 'utf8'); } catch (e) { if (required) throw e; return makeView([], base); }
  const ext = extname(lockPath);
  if (ext === '.yaml' || ext === '.yml') return pnpmLockView(text, base, { importer });
  try { return npmLockView(JSON.parse(text), base); } catch (e) { if (required) throw e; return makeView([], base); }
}

/** A view, or a parsed npm lock object (what older callers and tests pass) made into one. */
export function asView(lockOrView, baseDir = '.') {
  return typeof lockOrView?.production === 'function' ? lockOrView : npmLockView(lockOrView, baseDir);
}
