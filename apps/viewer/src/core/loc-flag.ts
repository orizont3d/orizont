// The instant-point path: a click anywhere, or a `?loc=<lat>,<lon>` link, opens a map made on the spot from global
// data. `?f=loc` (alone, repeated or in a comma list: `?f=loc,other`) turns it on for the visit. Without it `loc=`
// in a link is not read at all and nothing changes. ON for every visitor of the public build. The private build
// keeps it behind `?f=loc`.
import { PUBLIC } from './public-build';

export const LOC_FLAG_ID = 'loc';

/** True in the public build, else when the query string carries `f=loc`. */
export function locOn(search: string = typeof location !== 'undefined' ? location.search : '', isPublic: boolean = PUBLIC): boolean {
  if (isPublic) return true;
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim().toLowerCase()).includes(LOC_FLAG_ID);
}

/** The visit's flag: on in the public build; in the private one, off unless the page was opened with `?f=loc`. */
export const LOC_FLAG = { enabled: typeof location !== 'undefined' && locOn(location.search) } as const;
