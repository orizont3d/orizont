// The limits of a file a person opens on the map. Moved here from apps/viewer/src/userdata/config.ts, which still
// names them for the app; the values did not change. The free panel says them before a file is chosen, and the
// parse refuses past them with a sentence (messages.ts), never a guess.

export interface Limits {
  /** Bytes of the file the person picks or the link serves. */
  fileBytes: number;
  /** Bytes of everything a zip holds once unpacked (the zip bomb limit). */
  unzippedBytes: number;
  /** A zip's entries, counted before anything is unpacked. */
  zipEntries: number;
  /** One entry may not be more than this many times its packed size (when it is over 1 MB). */
  zipRatio: number;
  /** Features drawn directly; more is refused with a conversion hint. */
  features: number;
  /** Columns kept per feature, and the length of one value and one column name (display only, never HTML). */
  columns: number;
  textChars: number;
  nameChars: number;
  /** JSON / XML / WKT nesting. */
  depth: number;
  /** Positions in one geometry. */
  positionsPerGeometry: number;
  /** Seconds a link may take. */
  fetchSeconds: number;
}

/** Calibrate in the browser (the study's 100 MB / 1M objects were not measured without Chrome). */
export const LIMITS: Limits = {
  fileBytes: 50 * 1024 * 1024,
  unzippedBytes: 200 * 1024 * 1024,
  zipEntries: 64,
  zipRatio: 100,
  features: 250_000,
  columns: 200,
  textChars: 1000,
  nameChars: 64,
  depth: 64,
  positionsPerGeometry: 2_000_000,
  fetchSeconds: 30,
};
