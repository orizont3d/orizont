import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const SWITCHED_STEPS = ['ua', 'globfp'];

/** The switched steps that are off. */
export const offSteps = (switches) => SWITCHED_STEPS.filter((k) => switches?.[k] !== true);

/** Each { where, counts } a manifest holds: counts = heights per h_src. */
export function heightCounts(name, manifest) {
  const out = [];
  if (Array.isArray(manifest?.files)) for (const f of manifest.files) if (f?.h_src_n) out.push({ where: `${name} ${f.name ?? '?'}`, counts: f.h_src_n });
  const st = manifest?.buildings?.stats;
  if (st?.height_src_n) out.push({ where: `${name} buildings`, counts: st.height_src_n });
  return out;
}

/** The problems: one line per manifest entry that counts heights from a switched-off step. Empty = PASS. */
export function heightLicenceProblems(manifests, switches) {
  const off = offSteps(switches);
  const problems = [];
  for (const [name, m] of Object.entries(manifests)) {
    for (const { where, counts } of heightCounts(name, m)) {
      for (const k of off) if ((Number(counts[k]) || 0) > 0) problems.push(`${where}: ${counts[k]} heights from '${k}' while its licence switch is off (src/core/licence-switches.json); rebuild without it`);
    }
  }
  return problems;
}

/** The data manifests the public build serves, read from a data folder: { 'path': json }. Throws when the folder is missing. */
export function readDataManifests(dataDir) {
  if (!existsSync(dataDir)) throw new Error(`no data folder ${dataDir} (set PUBLIC_DATA_DIR)`);
  const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
  const out = {};
  const g = join(dataDir, '_global', 'overture-buildings.json');
  if (existsSync(g)) out['_global/overture-buildings.json'] = read(g);
  for (const d of readdirSync(dataDir).filter((x) => !x.startsWith('_') && !x.startsWith('.')).sort()) {
    const p = join(dataDir, d, 'manifest.json');
    if (existsSync(p)) out[`${d}/manifest.json`] = read(p);
  }
  return out;
}
