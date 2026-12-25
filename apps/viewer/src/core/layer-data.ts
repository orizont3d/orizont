// Offering it would draw nothing (a 404) and an empty neighbourhood ranking. The panel shows such a module apart,
// switched off, with the reason ("Not mapped here"); null over wrong. Pure.
import type { Manifest } from '@orizont3d/data/manifest';
import type { OdModule } from './module';
import { gateModules } from './licence/outputs';
import { outputProfileOf } from '@orizont3d/core/licence/output-gate';
import { PROFILE, type Profile } from './profile';
import type { Lang, Place } from './types';

/** The manifest says the source holds nothing: marked `empty`, or a count of 0 with no file written. */
export function emptyLayer(manifest: Manifest | null | undefined, source: string): boolean {
  const e = manifest?.[source];
  if (!e) return false;
  return (e.stats as Record<string, unknown> | undefined)?.empty === true || (e.count === 0 && !Object.keys(e.files ?? {}).length);
}

/** The offered modules split by their data: `shown` the ones with data in every required source, `unmapped` the
 *  others. While the manifest loads (null) every module stays shown, as before. */
export function splitByData(offered: OdModule[], manifest: Manifest | null | undefined): { shown: OdModule[]; unmapped: OdModule[] } {
  const shown: OdModule[] = [], unmapped: OdModule[] = [];
  for (const m of offered) (m.requires.some((s) => emptyLayer(manifest, s)) ? unmapped : shown).push(m);
  return { shown, unmapped };
}

/** The reason shown beside an unmapped layer. */
export const UNMAPPED_REASON = { ro: 'Necartate aici', en: 'Not mapped here' } as const;

/** The layer panel does not offer a module that rests on a source at level D (licence not confirmed, or no level at
 *  all): `held` with the reason, the module's own `heldBack` when it says one. Only the panel and a link's own layers:
 *  a story step that names such a module still draws it, and the places gate (check:places) lists the step. The
 *  commercial profile already drops it (core/profile.ts inProfile). */
export function splitByLicence(offered: OdModule[], place: Pick<Place, 'credits'>, profile: Profile = PROFILE): { shown: OdModule[]; held: { module: OdModule; credits: string[]; reason: Record<Lang, string> }[] } {
  // C10b: the one license gate (core/licence/output-gate.ts), path `view`; only the place's own credits count here (a key
  // the place does not have is the module's business, availableModules), as before.
  const shown: OdModule[] = [], held: { module: OdModule; credits: string[]; reason: Record<Lang, string> }[] = [];
  if (profile !== 'public') return { shown: offered, held };
  for (const m of offered) {
    const own = { ...m, credits: (p: Place) => m.credits(p).filter((k) => place.credits[k]) } as OdModule;
    const r = gateModules([own], place as Place, outputProfileOf(profile), 'view');
    const d = r.withheld.map((w) => w.source.id);
    if (d.length) held.push({ module: m, credits: d, reason: m.heldBack ?? HELD_REASON });
    else shown.push(m);
  }
  return { shown, held };
}

/** The reason beside a held-back layer when the module says none. */
export const HELD_REASON = { ro: 'Ascuns: licența sursei nu e confirmată încă', en: 'Hidden: the source\'s license is not confirmed yet' } as const;
