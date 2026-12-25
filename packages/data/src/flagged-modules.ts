// Modules a place offers only for a visit that asks for them with `?f=<flag>`
// (several: `?f=a,b` or `?f=a&f=b`). Off by default: without the flag nothing changes for a visitor. Unknown flags are
// ignored; a module still needs every source it requires (core/module.ts availableModules).

/** Flag -> the module ids it turns on. */
export const FLAGGED_MODULES: Record<string, string[]> = {
  'geo-istorie': ['geo-istorie', 'geomorfologie'],
  // The age bands of the census grid, off until the licence of the Romanian census is decided
  demografie: ['varsta'],
};

/** The flags asked for in a query string, known ones only, each once. */
export function flagsOf(search: string): string[] {
  const asked = new Set(new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((s) => s.trim().toLowerCase()).filter(Boolean));
  return Object.keys(FLAGGED_MODULES).filter((k) => asked.has(k));
}

/** The module ids the visit's flags add (none outside a browser). */
export function flaggedModuleIds(search: string = typeof location !== 'undefined' ? location.search : ''): string[] {
  return [...new Set(flagsOf(search).flatMap((f) => FLAGGED_MODULES[f]))];
}
