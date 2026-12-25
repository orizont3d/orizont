// The source sheet of a project: one row per source, the credit line, the warnings. Pure data, no React, no MapLibre.
// The layer record and its `Provenance` come from core/layers; the profile and the 4 certainty steps from core/.
import type { Tier } from '@orizont3d/core/layers/types';
import type { Certainty as CertaintyStep } from '../certainty';

export type { Tier };
export type SheetLang = 'en' | 'ro';
/** The data profile the sheet is judged for (core/profile.ts): public shows B / D with a notice, commercial excludes them. */
export type SheetProfile = 'public' | 'commercial';

/** How a licence string was read. `spdx` = an SPDX id (or an AND of ids); `public-domain` / `own` = a plain statement with
 *  no SPDX id of its own; `free-text` = something we do not recognize (kept as written, warned); `none` = no licence. */
export type LicenceKind = 'spdx' | 'public-domain' | 'own' | 'free-text' | 'none';
export interface LicenceReading {
  kind: LicenceKind;
  /** The SPDX expression when kind = spdx (`ODbL-1.0`, `ODbL-1.0 AND CDLA-Permissive-2.0`), else null. */
  spdx: string | null;
  /** The licence as written in the layer / place.json, untouched. */
  written: string | null;
  nonCommercial: boolean;
  shareAlike: boolean;
}

export type WarningCode =
  | 'tier-not-commercial'   // tier B or D (or no tier = D) in the commercial profile
  | 'tier-unconfirmed'      // no tier given: counts as D (core/profile.ts), shown as "not confirmed"
  | 'attribution-missing'   // the source has no name
  | 'licence-missing'       // no licence: shown as "License not confirmed", never hidden
  | 'licence-unrecognized'  // a licence text that is not an SPDX id we know
  | 'noncommercial-notice'  // B on the public profile: the visible notice
  | 'studio-v0-differs'
  | 'year-missing'
  | 'certainty-missing';
export type Severity = 'block' | 'warn' | 'info';
export interface SheetWarning { code: WarningCode; severity: Severity; layerIds: string[]; sourceText: string | null; message: string }

export interface SheetRow {
  /** The layers drawn from this source (same name + licence + tier + year + certainty = one row). */
  layerIds: string[];
  layerNames: string[];
  /** The source named, or null (never invented). */
  source: string | null;
  url: string | null;
  tier: Tier | null;
  /** The tier as the gates read it: no tier counts as D. */
  effectiveTier: Tier;
  licence: LicenceReading;
  year: number | null;
  certainty: CertaintyStep | null;
  /** The label of the certainty step in the sheet's language, or null when not stated. */
  certaintyLabel: string | null;
  /** The credit text as printed: the source, with the licence in brackets; "License not confirmed" when there is none. */
  attribution: string;
  /** The notice next to a B or D source (core/profile.ts creditNotice), else null. */
  notice: string | null;
  nonCommercial: boolean;
  /** Allowed in the commercial profile (A or C only), the rule of core/profile.ts. */
  commercialOk: boolean;
  /** The one license gate's answer on the public profile (tier D follows `D_ON_PUBLIC` of core/profile.ts). */
  publicOk: boolean;
  studioV0CommercialOk: boolean;
  visible: boolean;
}

export interface SourceSheet {
  profile: SheetProfile;
  lang: SheetLang;
  rows: SheetRow[];
  /** The one-line credit for a map / clip / export: the visible layers' sources, each once, with the B / D marks. */
  creditLine: string;
  /** The same sources as the list of a README / report (every layer, visible or not). */
  fullList: string[];
  warnings: SheetWarning[];
  /** True when any warning blocks. */
  blocked: boolean;
  /** Layers left out of the sheet (the person's own drawings), named so nothing disappears silently. */
  skipped: { id: string; name: string; reason: string }[];
}
