// `?f=verificari-module` (also in a list: `?f=a,verificari-module`) turns it on for one session. Without the flag
// nothing is checked, nothing is requested and nothing is shown. The contracts themselves (modules/<id>/checks.ts) are
// read either way, as data.
export const MODULE_CHECKS_FLAG = 'verificari-module';

/** True when the query string carries `f=verificari-module` (alone, repeated or in a comma list). */
export function moduleChecksOn(search: string): boolean {
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim()).includes(MODULE_CHECKS_FLAG);
}
