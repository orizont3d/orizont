// A record for each kind of layer the app already lists elsewhere. The old lists stay; the layer store mirrors them
// through `LayerStore.sync(ids, make)` with these functions.
import type { AnalysisRun, ResultProvenance } from '@orizont3d/core/analysis/types';
import { LAYER_COLORS, TIERS, defaultStyle, newRecord, unknownProvenance, type LayerRecord, type Provenance, type Tier } from '@orizont3d/core/layers/types';

/** A module of the app (the viewer's layer panel): the module draws itself, the record holds its place in the order. */
export function fromModule(mod: { id: string; title: Record<string, string> }, lang: string, provenance: Provenance = unknownProvenance()): LayerRecord {
  return newRecord(mod.id, mod.title[lang] ?? mod.id, 'module', mod.id, { provenance });
}

/** A layer of userdata's registry (a file or a link the person loaded). */
export function fromUserLayer(u: { id: string; parsed: { name: string; format: string }; source?: { kind?: string; url?: string } }, index: number): LayerRecord {
  return newRecord(u.id, u.parsed.name, 'userdata', `file:${u.parsed.name}`, { style: defaultStyle(LAYER_COLORS[index % LAYER_COLORS.length]) });
}

const tierOf = (level?: string): Tier | null => (level && (TIERS as string[]).includes(level) ? (level as Tier) : null);

export function fromStudioLayer(l: { id: string; name: string; origin: 'upload' | 'result'; source: string; license?: string; level?: string; estimated?: boolean; madeBy?: string; note?: string; run?: AnalysisRun; resultProvenance?: ResultProvenance }, index: number): LayerRecord {
  // a result made by the runner carries the provenance computed from its INPUTS; the tool's own level (the method's
  // license) is not the data's tier
  const rp = l.resultProvenance;
  const provenance: Provenance = rp
    ? { text: rp.sources.join(' + ').slice(0, 500) || null, licence: rp.licenses.join(' + ').slice(0, 500) || null, tier: rp.tier, year: null, certainty: rp.certainty }
    : { text: l.source || null, licence: l.license ?? null, tier: tierOf(l.level), year: null, certainty: l.estimated ? 'estimated' : null };
  const r = newRecord(l.id, l.name, l.origin === 'result' ? 'analysis' : 'userdata', l.origin === 'result' ? `run:${l.madeBy ?? l.id}` : `file:${l.name}`, { style: defaultStyle(LAYER_COLORS[index % LAYER_COLORS.length]), provenance });
  if (l.note) r.note = l.note;
  if (l.run) r.analysis = l.run;
  return r;
}

/** The person's drawings (adopt/adnotari) as one layer of the list. */
export const annotationRecord = (id = 'annotations'): LayerRecord => newRecord(id, 'Drawings', 'annotation', 'annotations');
