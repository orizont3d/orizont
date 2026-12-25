// The city through its eras, first stage: an old sheet georeferenced and draped on the 3D terrain. Off, nothing
// changes: no panel, no request for a file, no credit. Read once as the app loads (app/link-flags.ts sets `enabled`).
//
// The sheet: Austro-Hungarian special map 1:75,000, Kolozsvar (NYPL via Wikimedia Commons, CC0, tier A; place.json
// credit `nypl-commons`), georeferenced by pipeline/historic/epoci.py. Its positions are approximate, so every place it
// is shown carries epociLabel() with the RMS the pipeline measured on an independent check (the railway).
import type { Lang } from './types';

export const EPOCI_FLAG_ID = 'epoci';
export const EPOCI_FLAG = { enabled: false };

/** Only Cluj-Napoca has the sheet. */
export const EPOCI_PLACE = 'cluj-napoca';
/** The sidecar the pipeline writes (year, credit, licence, tier, RMS, control points) and the raster tiles. */
export const EPOCI_META_FILE = 'epoci-ah-75k.json';
export const EPOCI_TILES_FILE = 'historic-epoci-ah-75k.pmtiles';
/** Stage 3: the era's built-up mass. */
export const EPOCI_MASS_FILE = 'epoci-ah-75k-mass.geojson';
/** The label the mass carries wherever it is shown, the same words as the pipeline's (historic/epoci.py MASS_LABEL). */
export const EPOCI_MASS_LABEL: Record<Lang, string> = {
  en: 'modeled from the old map: built-up mass, not single buildings; heights from a type table, illustrative',
  ro: 'modelat după harta veche: masa construită, nu clădiri; înălțimi dintr-un tabel pe tipuri, ilustrative',
};
/** The mass starts hidden: the sheet is what the layer shows first; the 3D is one tick away. */
export const EPOCI_MASS_ON = false;
/** The place credit behind the layer; the gate is asked on it before anything is fetched. */
export const EPOCI_CREDIT = 'nypl-commons';
/** Our part of the credit line. */
export const EPOCI_CREDIT_TEXT = 'Militargeographisches Institut, Spezialkarte 1:75,000, Kolozsvar (New York Public Library, Wikimedia Commons, CC0); georeferenced by MapTheClouds on the sheet frame and today\'s OpenStreetMap';
/** The manifest-like key for the attribution list. */
export const EPOCI_KEY = 'epoci';
/** The opacity the sheet starts at: today's map shows through. */
export const EPOCI_OPACITY = 0.75;

/** The honesty label, the same words as the pipeline's (historic/epoci.py sidecar). */
export function epociLabel(lang: Lang, rmsM: number | null): string {
  const rms = rmsM === null || !Number.isFinite(rmsM) ? null : Math.round(rmsM);
  if (lang === 'ro') return `hartă istorică georeferențiată, poziții aproximative (RMS ${rms ?? 'necunoscut'}${rms === null ? '' : ' m'})`;
  return `georeferenced historical map, positions approximate (RMS ${rms ?? 'unknown'}${rms === null ? '' : ' m'})`;
}

/** True when the query string carries `f=epoci` (alone, repeated or in a comma list). */
export function epociOn(search: string): boolean {
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim()).includes(EPOCI_FLAG_ID);
}
