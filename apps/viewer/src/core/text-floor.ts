// `?f=text12` (also in a list, `?f=a,text12`) sets the class `text12` on <html>, and index.css gives it `--text-floor:
// 12px`: the small text goes up to 12 px for that visit. TEXT12_DEFAULT puts the class on for every visit at launch;
// with it false, nothing changes without the flag. The map's labels (MapLibre symbols, canvases) and SVG text in a
// viewBox are not CSS px and stay out (font-floor.test.ts).
export const TEXT12_FLAG = 'text12';
export const TEXT_FLOOR_PX = 12;

/** True = the 12 px floor for every visitor at launch; false = only with `?f=text12`. */
export const TEXT12_DEFAULT = true;

/** True when the 12 px floor is on for this link: on at launch, else when the query string asks for it. */
export function text12On(search: string, byDefault: boolean = TEXT12_DEFAULT): boolean {
  if (byDefault) return true;
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).some((s) => s.trim().toLowerCase() === TEXT12_FLAG);
}

/** Read once at load (the app rewrites the link as it runs): the class on <html> when the flag is on, else nothing. */
export function applyTextFloor(root: Pick<Element, 'classList'>, search: string, byDefault: boolean = TEXT12_DEFAULT): boolean {
  const on = text12On(search, byDefault);
  if (on) root.classList.add(TEXT12_FLAG);
  return on;
}

// `?f=tinte44` puts the class `tinte44` on <html> and ui/simple-ui-css.ts moves the Tools column left of the map's
// controls on a narrow screen, so no target covers another. TARGETS44_DEFAULT makes the move the default at launch, so
// the allow-list entry has left.
export const TARGETS44_FLAG = 'tinte44';

/** True = the Tools column beside the controls for every visitor at launch. */
export const TARGETS44_DEFAULT = true;

export function targets44On(search: string, byDefault: boolean = TARGETS44_DEFAULT): boolean {
  if (byDefault) return true;
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).some((s) => s.trim().toLowerCase() === TARGETS44_FLAG);
}

export function applyTargets44(root: Pick<Element, 'classList'>, search: string, byDefault: boolean = TARGETS44_DEFAULT): boolean {
  const on = targets44On(search, byDefault);
  if (on) root.classList.add(TARGETS44_FLAG);
  return on;
}
