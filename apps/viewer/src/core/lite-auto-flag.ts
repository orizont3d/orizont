// The device's own verdict switches the map to 2D only for a visit that asks for it with `?f=lite-auto` (alone,
// repeated or in a comma list), or when LITE_AUTO_DEFAULT is true. The link's `?mode=2d` (or `?lite=1`) and the
// visitor's own 2D / 3D choice work in both cases; an export and a capture link never switch.
export const LITE_AUTO_FLAG_ID = 'lite-auto';

export const LITE_AUTO_DEFAULT = true;

/** True when the device's signals may switch the map to 2D for this link. */
export function liteAutoOn(search: string, byDefault: boolean = LITE_AUTO_DEFAULT): boolean {
  if (byDefault) return true;
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim().toLowerCase()).includes(LITE_AUTO_FLAG_ID);
}
