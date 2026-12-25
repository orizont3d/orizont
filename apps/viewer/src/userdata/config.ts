
// The limits moved to the public core with the file reader; named here as before, so every reader of config.limits is
// unchanged.
import { LIMITS, type Limits } from '@orizont3d/core/userdata/limits';
export type { Limits };

export const config = {
  /** Q1: no upload to a server; only the person's own browser reads the file. */
  upload: 'none' as const,
  /** In memory for the visit, plus "Keep on this device" in this browser's IndexedDB with "Delete" (keep.ts). Saving
   *  to an account and sharing stay pro, when accounts open. */
  keep: 'indexeddb' as const,
  /** The formats said in the free panel (v1). KML, Shapefile and WKT stay in the code, unannounced until a Play. */
  announced: ['geojson', 'csv', 'gpx'] as const,
  /** Q2: links allowed, never loaded without the person confirming the domain. */
  allowUrl: true,
  /** Q3: empty = any https host after the confirmation; fill with host names to keep a white list. */
  allowedHosts: [] as string[],
  searchEntry: false,
  /** Q7: calibrate in the browser (the study's 100 MB / 1M objects were not measured without Chrome). */
  limits: LIMITS,
  /** Q8: the name in the interface. */
  title: { en: 'Your data', ro: 'Datele tale' },
  /** Neutral colour of a layer with no attribute chosen. */
  defaultColor: '#3a7ca5',
  noDataColor: '#9aa0a6',
  /** The licences the person may declare; the declaration is theirs, never checked here. */
  licences: ['Unknown', 'Public domain / CC0', 'CC BY', 'CC BY-SA', 'ODbL', 'Open Government Licence', 'Proprietary, mine', 'Proprietary, third party'],
  /** The one flag: the module is off unless the page says `?userdata=1` or the build sets VITE_USERDATA=1. */
  flag: 'userdata',
};

export function userDataEnabled(search: string, env: Record<string, unknown> = import.meta.env as Record<string, unknown>): boolean {
  return new URLSearchParams(search).get(config.flag) === '1' || env.VITE_USERDATA === '1';
}
