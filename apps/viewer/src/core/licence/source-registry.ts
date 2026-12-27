// The source registry (schemas/sources.json) as a check reads it from the disk, with the evidence kept elsewhere laid over
// it: what was read to check a licence and by whom can stay in a file of your own, keyed by the same source ids. The
// registry says what the source is (name, attribution, licence, tier); the evidence file never changes that. Read by checks only,
// never by a build, so nothing of it reaches a bundle.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { canonicalJson } from './registry';
import type { RegistryStats, SourceEntry, SourcesFile } from './types';

export const REGISTRY_FILE = resolve(import.meta.dirname, '../../../../../schemas/sources.json');
const FIELDS = ['verifiedAt', 'verifiedBy', 'unverifiedReason', 'evidence', 'notes'] as const;

/** The evidence of one source: these fields replace the registry's; `licenceNote` is its licence's note. */
export type SourceEvidence = Omit<Partial<Pick<SourceEntry, (typeof FIELDS)[number]>>, 'verifiedBy'> & { verifiedBy?: string | null; licenceNote?: string };
export interface EvidenceFile {
  sources: Record<string, SourceEvidence>;
  /** Sources the registry does not have, whole. */
  added?: SourceEntry[];
}

/** The registry's figures, counted from its sources (the digest too). */
export function statsOf(sources: SourceEntry[]): RegistryStats {
  const by = (of: (s: SourceEntry) => string) => { const out: Record<string, number> = {}; for (const k of sources.map(of).sort()) out[k] = (out[k] ?? 0) + 1; return out; };
  return {
    count: sources.length, byTier: by((s) => s.tier), byLicenceStatus: by((s) => s.license.status),
    unverified: sources.filter((s) => !s.verifiedAt).length, digest: createHash('sha256').update(canonicalJson(sources)).digest('hex'),
  };
}

/** The registry with the evidence laid over it. Throws on an id the registry does not know, on a field that is not evidence
 *  and on an added source the registry already has. */
export function withEvidence(registry: SourcesFile, evidence: EvidenceFile): SourcesFile {
  const known = new Set(registry.sources.map((s) => s.id)), wrong: string[] = [];
  for (const [id, e] of Object.entries(evidence.sources)) {
    if (!known.has(id)) wrong.push(`${id}: not in the registry`);
    for (const k of Object.keys(e)) if (k !== 'licenceNote' && !(FIELDS as readonly string[]).includes(k)) wrong.push(`${id}.${k}: not evidence, it belongs to the registry`);
  }
  for (const s of evidence.added ?? []) { if (known.has(s.id)) wrong.push(`${s.id}: added, but already in the registry`); known.add(s.id); }
  if (wrong.length) throw new Error(`source evidence:\n  ${wrong.join('\n  ')}`);
  const sources = [...registry.sources.map((s) => {
    const { licenceNote, ...fields } = evidence.sources[s.id] ?? {};
    return { ...s, ...fields, ...(licenceNote === undefined ? {} : { license: { ...s.license, note: licenceNote } }) } as SourceEntry;
  }), ...(evidence.added ?? [])];
  return { ...registry, stats: statsOf(sources), sources };
}

/** The registry from the disk; `evidence`: the file laid over it (none = the registry as it is). A named file that is
 *  not there is an error, never a registry without its evidence. */
export function readSourceRegistry({ evidence, registry = REGISTRY_FILE }: { evidence?: string; registry?: string } = {}): SourcesFile {
  const file = JSON.parse(readFileSync(registry, 'utf8')) as SourcesFile;
  if (!evidence) return file;
  if (!existsSync(evidence)) throw new Error(`source evidence: ${evidence} is not there`);
  return withEvidence(file, JSON.parse(readFileSync(evidence, 'utf8')) as EvidenceFile);
}
