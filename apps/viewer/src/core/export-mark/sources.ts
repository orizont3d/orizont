// Turns what the export points hold into layer records for the source sheet. Nothing is invented: a missing license or
// tier stays missing and shows as "License not confirmed".
import { TIERS, newRecord, type LayerRecord, type Tier } from '@orizont3d/core/layers/types';
import type { Credit, Place } from '../types';
import type { MarkInput, MarkSource } from './types';

const tierOf = (t: string | null | undefined): Tier | null => (t && (TIERS as string[]).includes(t.toUpperCase()) ? (t.toUpperCase() as Tier) : null);

const isRecord = (x: LayerRecord | MarkSource): x is LayerRecord => 'provenance' in x && 'kind' in x;

/** One record per input, in order. A record passes through unchanged. */
export function toRecords(input: MarkInput): LayerRecord[] {
  return input.map((x, i) => {
    if (isRecord(x)) return x;
    const name = x.name ?? x.text ?? `source ${i + 1}`;
    return newRecord(`export-src-${i}`, name, 'module', `export:${i}`, {
      provenance: { text: x.text?.trim() || null, licence: x.license?.trim() || null, tier: tierOf(x.tier), year: x.year ?? null, certainty: null, url: x.url },
    });
  });
}

/** place.json credits (the app's Credit) as sources. */
export const fromCredits = (credits: readonly Credit[]): MarkSource[] => credits.map((c) => ({ text: c.text, license: c.license, tier: c.tier ?? null, url: c.url, name: c.name }));

/** The credits of a place by key; a key the place does not have is left out (it is the caller's list that is wrong, not the data). */
export const fromPlaceKeys = (place: Pick<Place, 'credits'>, keys: readonly string[]): MarkSource[] =>
  fromCredits([...new Set(keys)].map((k) => place.credits[k]).filter((c): c is Credit => !!c));

/** The credits of the modules that are on (module.credits(place) gives the keys, as core/report.ts reads them). */
export const fromModules = (mods: ReadonlyArray<{ credits(place: Place): string[] }>, place: Place): MarkSource[] =>
  fromPlaceKeys(place, mods.flatMap((m) => m.credits(place)));

/** A layer's manifest entry or export-selectie's LayerMeta: source + license + tier. */
export const fromLayerMeta = (m: { name?: string; source: string; license: string; tier?: string; url?: string }): MarkSource => ({ text: m.source, license: m.license, tier: m.tier ?? null, url: m.url, name: m.name });

/** `level` is the tier letter. */
export const fromStudioLayers = (layers: ReadonlyArray<{ name: string; source: string; license?: string; level?: string }>): MarkSource[] =>
  layers.map((l) => ({ text: l.source, license: l.license ?? null, tier: l.level ?? null, name: l.name }));
