// The source registry (schemas/sources.json) as the app reads it: an index by id and one source resolved for a place
// (the place's own text, link and licence text over the canonical ones). Pure; the file comes in as data.
import type { ResolvedSource, SourceEntry, SourcesFile } from './types';

export interface SourceRegistry { file: SourcesFile; byId: Map<string, SourceEntry> }

export function indexRegistry(file: SourcesFile): SourceRegistry {
  return { file, byId: new Map(file.sources.map((s) => [s.id, s])) };
}

/** One source in one place; undefined when the registry does not know the id. */
export function resolve(reg: SourceRegistry, id: string, place?: string): ResolvedSource | undefined {
  const s = reg.byId.get(id);
  if (!s) return undefined;
  const o = (place && s.overrides?.[place]) || {};
  const url = 'url' in o ? o.url ?? undefined : s.url;
  return {
    id, tier: o.tier ?? s.tier, text: o.attribution ?? s.attribution.en,
    licenseWritten: o.licenseWritten ?? s.license.written, spdx: o.spdx ?? s.license.spdx,
    ...(url ? { url } : {}), private: !!s.private, nonCommercial: s.nonCommercial,
  };
}

/** The form the Python side hashes too (json.dumps sort_keys, no spaces): the proof both read the same registry. */
export function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(',')}}`;
}
