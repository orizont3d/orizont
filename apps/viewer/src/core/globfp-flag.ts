import { LICENCE_SWITCHES } from './licence-switches';

export const GLOBFP_ID = 'globfp';
export const GLOBFP_CREDIT = '3d-globfp';

export const GLOBFP_DEFAULT: boolean = LICENCE_SWITCHES.globfp;

/** True when 3D-GloBFP is on for this link: on at launch, else when the query string carries `f=globfp`. */
export function globfpOn(search: string, byDefault: boolean = GLOBFP_DEFAULT): boolean {
  if (byDefault) return true;
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim()).includes(GLOBFP_ID);
}

/** The visit's flag: on at launch; with the default false, `enabled` only when the page was opened with `?f=globfp`. */
export const GLOBFP_FLAG = { enabled: globfpOn(typeof location !== 'undefined' ? location.search : '') } as const;

/** A place's credits without the 3D-GloBFP one while the flag is off (the same object when there is nothing to drop). */
export function withoutGlobfpCredit<P extends { credits?: Record<string, unknown> }>(place: P, on = GLOBFP_FLAG.enabled): P {
  if (on || !place.credits || !(GLOBFP_CREDIT in place.credits)) return place;
  const { [GLOBFP_CREDIT]: _drop, ...credits } = place.credits;
  return { ...place, credits };
}
