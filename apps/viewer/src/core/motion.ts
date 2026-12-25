// The visitor asked for less motion (WCAG 2.3.3): from the system, or from the app's own "Stop the animations" switch
// (WCAG 2.2.2: anything moving on its own for more than 5 s can be stopped). Read once where needed; false
// outside a browser (tests).
const KEY = 'od:still';

export function systemReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** The app's own switch, kept in this browser (it may be unavailable: then off). */
export function stillChosen(): boolean {
  try { return typeof localStorage !== 'undefined' && localStorage.getItem(KEY) === '1'; } catch { return false; }
}

export function prefersReducedMotion(): boolean {
  return systemReducedMotion() || stillChosen();
}

/** Turn the switch and reload: the layers read the choice once, as they read the system's. */
export function chooseStill(on: boolean) {
  try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* no storage: nothing to keep */ }
  window.location.reload();
}
