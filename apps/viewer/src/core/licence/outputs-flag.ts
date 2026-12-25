// The gate is asked either way. The private paths act on it always.
export const LICENCE_OUTPUTS_FLAG = 'licente-iesiri';

/** True when the query string asks the public output paths to act on the license gate. */
export function licenceOutputsOn(search: string = typeof location !== 'undefined' ? location.search : ''): boolean {
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).some((s) => s.trim().toLowerCase() === LICENCE_OUTPUTS_FLAG);
}
