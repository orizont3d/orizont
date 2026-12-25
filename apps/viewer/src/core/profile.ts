// The two data profiles of the same engine. Every source, a non-commercial (B) one with a visible notice; a
// not-yet-confirmed (D) one is blocked. Only open (A) and proprietary-API (C) sources; a module resting on a B or D
// source is not offered at all (null over wrong). The build picks the profile: VITE_PROFILE=commercial.
import { D_ON_PUBLIC, isNonCommercialLicense, licenseGate as outputGate, outputProfileOf } from '@orizont3d/core/licence/output-gate';
import type { OdModule } from './module';
import type { Credit, Lang, Place } from './types';

export type Profile = 'public' | 'commercial';
export type Tier = 'A' | 'B' | 'C' | 'D';

export const parseProfile = (s: string | undefined): Profile => (s === 'commercial' ? 'commercial' : 'public');
export const PROFILE: Profile = parseProfile(import.meta.env.VITE_PROFILE as string | undefined);

/** DECIDED: tier D is blocked everywhere, the public profile included; the constant lives with the output gate
 *  (core/licence/output-gate.ts) and is re-exported here. */
export { D_ON_PUBLIC, isNonCommercialLicense };

/** PROVISIONAL: when the build and the project name different profiles, the stricter one wins (commercial over
 *  public). */
export const stricterProfile = (...profiles: (Profile | null | undefined)[]): Profile => (profiles.includes('commercial') ? 'commercial' : 'public');

/** A project's or a page's "use" as a profile. */
export const profileOfUse = (use: string | null | undefined): Profile => (use === 'commercial' ? 'commercial' : 'public');

export interface GateSource {
  /** The data tier; none counts as D (not confirmed). */
  tier?: Tier | null;
  /** The license as written (SPDX id or text): a non-commercial license restricts the source like tier B. */
  license?: string | null;
  /** Set by a result made from at least one non-commercial input (its own tier may be A or C). */
  nonCommercial?: boolean;
}
export type GateReason = 'non-commercial' | 'unconfirmed';
export interface GateAnswer {
  allowed: boolean;
  /** The tier the gate judged: the source's, or D when it has none. */
  tier: Tier;
  /** Tier B, a non-commercial license, or a non-commercial input. */
  nonCommercial: boolean;
  /** Why it is blocked (when not allowed) or what the visible notice must say (when allowed); null = nothing to say. */
  reason: GateReason | null;
}

/** The one license gate for one source (an adapter of core/licence/output-gate.ts licenseGate, path `view`).
 *  COMMERCIAL: only tier A or C with a license that allows commercial use. PUBLIC: everything, a non-commercial source
 *  with a notice; an unconfirmed (tier D) source is blocked here too. */
export function licenseGate(src: GateSource, profile: Profile): GateAnswer {
  const tier: Tier = src.tier ?? 'D';
  const nonCommercial = tier === 'B' || src.nonCommercial === true || isNonCommercialLicense(src.license);
  const reason: GateReason | null = tier === 'D' ? 'unconfirmed' : nonCommercial ? 'non-commercial' : null;
  const allowed = outputGate([{ id: 'source', tier, license: src.license ?? null, nonCommercial: src.nonCommercial === true }], outputProfileOf(profile), 'view').ok;
  return { allowed, tier, nonCommercial, reason };
}

/** The tiers of a module's sources in a place; a credit without a tier counts as unconfirmed. */
export function moduleTiers(mod: OdModule, place: Place): Tier[] {
  return mod.credits(place).map((k) => place.credits[k]).filter(Boolean).map((c) => c.tier ?? 'D');
}

/** A module is offered in a profile when every one of its sources passes the gate there. On PUBLIC the viewer shows
 *  every module, whatever `D_ON_PUBLIC` says about copies that leave the app. */
export function inProfile(mod: OdModule, place: Place, profile: Profile): boolean {
  if (mod.profiles && !mod.profiles.includes(profile)) return false;
  return profile === 'public' || mod.credits(place).map((k) => place.credits[k]).filter(Boolean).every((c) => licenseGate(c, profile).allowed);
}

/** A place's source outside the modules (an effect's data, e.g. the timetable of the pulses) in a profile: on PUBLIC
 *  always, on COMMERCIAL only when its credit is open (A) or a proprietary API (C); no credit counts as unconfirmed. */
export function sourceInProfile(place: Place, key: string, profile: Profile): boolean {
  if (profile === 'public') return true;
  const credit = place.sources[key]?.credit;
  return licenseGate((credit && place.credits[credit]) || {}, profile).allowed;
}

/** The visible notice next to a non-commercial or unconfirmed source; none for open and API sources. */
export function creditNotice(c: Credit, lang: Lang): string | null {
  const g = licenseGate(c, 'public');
  if (g.reason === 'non-commercial') return lang === 'ro' ? `Date pentru uz necomercial, sursa ${c.text}` : `Non-commercial data, source ${c.text}`;
  if (g.reason === 'unconfirmed') return lang === 'ro' ? `Licența încă neconfirmată, sursa ${c.text}` : `License not confirmed yet, source ${c.text}`;
  return null;
}

/** The notice of a place's source by its key (a chart's layer, an effect's data); null when open, an API or unknown. */
export function sourceNotice(place: Place, key: string, lang: Lang): string | null {
  const id = place.sources[key]?.credit;
  const c = id ? place.credits[id] : undefined;
  return c ? creditNotice(c, lang) : null;
}
