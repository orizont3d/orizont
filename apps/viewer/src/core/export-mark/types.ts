// The license mark on every export: the types. Pure data, no React, no MapLibre.
import type { LayerRecord, Provenance } from '@orizont3d/core/layers/types';
import type { Profile } from '../profile';
import type { SheetLang, SourceSheet } from '../provenance-sheet';

/** Every way something leaves the app. `png` is the map with the strip; `press` the 1600 px picture for the press. */
export type ExportKind = 'png' | 'press' | 'embed' | 'csv' | 'pdf' | 'geojson' | 'geoparquet' | 'svg' | 'text' | 'json' | 'glb';

export interface MarkSource {
  /** The source, named. */
  text: string | null;
  license?: string | null;
  tier?: string | null;
  url?: string;
  year?: number | null;
  /** A name for the layer (only used in warnings and the sheet). */
  name?: string;
}
/** What `buildMark` accepts: layer records, or plain sources; a mix is fine. */
export type MarkInput = ReadonlyArray<LayerRecord | MarkSource>;

export interface MarkOptions {
  profile?: Profile;
  lang?: SheetLang;
  /** The credit line stops here (an image strip); the marks stay, the last sources become "+N more". */
  maxCreditChars?: number;
}

/** Which marks the export carries. */
export type MarkFlag = 'none' | 'non-commercial' | 'not-confirmed' | 'both';

export interface Blocked {
  code: 'tier-not-commercial' | 'no-source';
  /** The sources that stop it, as named. */
  sources: string[];
  message: string;
}

export interface ExportMark {
  profile: Profile;
  lang: SheetLang;
  /** The commercial profile and a B / D / unconfirmed source (or none named): the export must not be made. */
  blocked: Blocked | null;
  /** "Sources: A; B (non-commercial)"; "Sources: not stated" when there is none. */
  creditLine: string;
  /** One sentence per B / D / unconfirmed source (core/profile.ts creditNotice) and per missing license. */
  notices: string[];
  flag: MarkFlag;
  /** The short stamp for a picture or a footer: "Non-commercial data" / "License not confirmed"; null when clean. */
  stamp: string | null;
  /** Everything that must be printed on a picture, a PDF page or a CSV footer: credit line, stamp, notices. */
  lines: string[];
  /** The same sources as the list of a README (every layer). */
  fullList: string[];
  sheet: SourceSheet;
}

export type { LayerRecord, Provenance };
