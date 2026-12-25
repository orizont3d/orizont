/** `boxes`: false draws the neighborhood names as plain text in `color` at `opacity` with a thin halo, no box, UNDER
 *  the data layers; true keeps the boxes. Discreet names on every theme, small spaced capitals, gray #6b7076 at 70 %, a
 *  thin white halo, under the data, fewer (from `minzoom` 12, only the larger districts of the base map). */
export const DISCREET_LABEL_GRAY = '#6b7076';
/** The same gray lifted for a dark paper. */
export const DISCREET_LABEL_GRAY_DARK = '#8a8f96';
export const labels = (legacy = false, dark = false) => ({
  size: 10.5, letterSpacing: 0.14, streetNameSpread: 3, hierarchy: false,
  boxes: legacy, color: legacy ? '' : dark ? DISCREET_LABEL_GRAY_DARK : DISCREET_LABEL_GRAY, opacity: legacy ? 1 : 0.7, minzoom: legacy ? 11 : 12,
  /** false: no neighborhood names at all (a step whose own symbols carry the names it speaks of) */ names: true,
});
export const isPostedTheme = (theme?: unknown): boolean => /-posted$/.test(String((theme as { id?: unknown } | undefined)?.id ?? ''));
