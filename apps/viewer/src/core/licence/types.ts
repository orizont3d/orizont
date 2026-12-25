// The types of the one source registry and the one licence gate. The registry is schemas/sources.json (written by
// tools/catalog/sources_registry.py, read here and by pipeline/common/sources_registry.py); the matrix is
// schemas/licence-matrix.json. Pure types.
import type { Lang } from '../types';

/** A open, B non-commercial (or with written permission), C a proprietary service under its terms, D licence not
 *  confirmed, U data a person brought. */
export type Tier = 'A' | 'B' | 'C' | 'D' | 'U';
export const TIERS: Tier[] = ['A', 'B', 'C', 'D', 'U'];

/** Where something goes out. */
export type Use = 'view-public' | 'view-commercial' | 'export-png' | 'export-data' | 'embed' | 'static-page' | 'public-repo' | 'client-deliverable';
export const USES: Use[] = ['view-public', 'view-commercial', 'export-png', 'export-data', 'embed', 'static-page', 'public-repo', 'client-deliverable'];

/** allow = yes; notice = yes with the visible mark; block = no. */
export type Cell = 'allow' | 'notice' | 'block';

/** spdx: an SPDX expression (it may hold LicenseRef- parts); licenseref: a named licence with no SPDX id; U: no licence
 *  can be stated, the note says why. */
export type LicenceStatus = 'spdx' | 'licenseref' | 'U';
export interface SourceLicence { status: LicenceStatus; spdx: string | null; written: string; note?: string }

export interface SourceOverride { attribution?: string; licenseWritten?: string; spdx?: string; url?: string | null; tier?: Tier; short?: string | Record<string, string> | null }

export interface EnvDataset { id: string; title: string; license: string; tier: Tier; certainty?: 'measured' | 'modeled' | 'estimated'; domains: string[]; status: 'in-use' | 'on-branch' | 'candidate' | 'requested'; ref: string; branch?: string; resolution?: string; decision?: string }

export interface SourceEntry {
  id: string;
  /** credit: a place credits it; candidate: in a study or asked for, no code reads it yet; user: data a person brings. */
  kind: 'credit' | 'candidate' | 'user' | 'global';
  name: string;
  provider?: string;
  /** The exact attribution; `ro` null when nobody has written it in Romanian (never machine-translated). */
  attribution: { en: string; ro: string | null };
  short?: string | Record<string, string>;
  license: SourceLicence;
  tier: Tier;
  nonCommercial: boolean;
  shareAlike: boolean;
  private?: true;
  url?: string;
  /** The day the licence was checked, and by whom; null = not recorded (NEVERIFICAT). */
  verifiedAt: string | null;
  verifiedBy: 'maintainer' | 'reference' | null;
  /** The licence page as the provider states it (tools/catalog/licence-checks.json). */
  licenseUrl?: string;
  /** What was read to check the licence: a provider page or a written reply on file, the date and what it says. */
  evidence?: { url?: string; file?: string; read: string; says: string }[];
  /** Why the licence is still NEVERIFICAT. */
  unverifiedReason?: string;
  overrides?: Record<string, SourceOverride>;
  places?: string[];
  layers?: string[];
  extracted?: { first: string; last: string };
  env?: EnvDataset[];
  notes?: string;
}

export interface RegistryStats { count: number; byTier: Record<string, number>; byLicenceStatus: Record<string, number>; unverified: number; digest: string }
export interface SourcesFile { $schema?: string; stats: RegistryStats; sources: SourceEntry[] }

/** One source as it holds in one place (the place's own text, link and licence text over the canonical ones). */
export interface ResolvedSource { id: string; tier: Tier; text: string; licenseWritten: string; spdx: string | null; url?: string; private: boolean; nonCommercial: boolean }

/** What goes out: a layer, a module, a basemap, with the registry ids of its sources. */
export interface GateItem { what: string; provenance: { sources: string[] }; /** The place whose credits are meant (its overrides). */ place?: string }

export type GateVerdict =
  | { ok: true; notice: null }
  | { ok: true; notice: Record<Lang, string> }
  | { ok: false; reasons: string[] };
