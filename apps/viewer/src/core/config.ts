// The places, themes and presets, filled from the content chunk (fillPlaces, fillThemes: called by loadContent before
// the first render); the containers keep their identity, so every module reads them as before. Resolves theme
// inheritance (`extends`).
import { deepMerge } from './fx';
import type { Place, Theme } from './types';
import { mirroredStyle } from './basemap-mirror';
import { withoutGlobfpCredit } from './globfp-flag';

/** Filled by fillPlaces. */
export const places: Record<string, Place> = {};
/** Filled by fillPlaces. */
export const placeIds: string[] = [];

/** Fills the places (once, from the content chunk). */
export function fillPlaces(placeFiles: Record<string, Place>) {
  // The 3D-GloBFP credit only with ?f=globfp (core/globfp-flag.ts): no Cluj building has that height yet.
  for (const p of Object.values(placeFiles)) places[p.id] = withoutGlobfpCredit(p);
  placeIds.splice(0, placeIds.length, ...Object.keys(places));
}
const rawThemes: Record<string, Partial<Theme> & { id: string }> = {};

/** The theme a story falls back to when it names one this build does not carry: `civic`, the default theme of both
 *  public places (core/main-themes.ts). */
export const FALLBACK_THEME = 'civic';
const warned = new Set<string>();

/** A theme with every field filled in from its parents. Child values win; objects are merged at every depth (`fx`).
 *  A theme this build does not have (a private one in the public build, a typo) is shown as FALLBACK_THEME, with one
 *  console warning per id, instead of stopping the app; only when the fallback itself is missing does it throw. */
export function resolveTheme(id: string, seen: string[] = []): Theme {
  const raw = rawThemes[id];
  if (!raw) {
    if (id === FALLBACK_THEME || !rawThemes[FALLBACK_THEME]) throw new Error(`Unknown theme: ${id}`);
    if (!warned.has(id)) { warned.add(id); console.warn(`theme "${id}" is not in this build: shown as "${FALLBACK_THEME}"`); }
    return resolveTheme(FALLBACK_THEME, seen);
  }
  if (seen.includes(id)) throw new Error(`Theme cycle: ${[...seen, id].join(' -> ')}`);
  if (!raw.extends) return raw as Theme;
  const parent = resolveTheme(raw.extends, [...seen, id]);
  return deepMerge(parent, raw);
}

// Presets: partial themes in themes/<id>/presets/<name>.json, picked with ?preset=<name>.
export const presets: Record<string, Partial<Theme>> = {};

/** A theme or preset with its OpenFreeMap style read from the mirror when one is configured; the same object otherwise. */
function withMirror<T extends Partial<Theme>>(t: T): T {
  const url = t.basemap?.style;
  return url && mirroredStyle(url) !== url ? { ...t, basemap: { ...t.basemap, style: mirroredStyle(url) } } : t;
}

/** Fills the themes and the presets (once, from the content chunk); the containers keep their identity. */
export function fillThemes(themeFiles: Record<string, Partial<Theme> & { id: string }>, presetFiles: Record<string, Partial<Theme>>) {
  // 2.34: with VITE_BASEMAP_BASE, the OpenFreeMap styles are read from our own mirror (core/basemap-mirror.ts).
  for (const t of Object.values(themeFiles)) rawThemes[t.id] = withMirror(t);
  for (const [path, p] of Object.entries(presetFiles)) {
    const m = /themes(?:-private)?\/([^/]+)\/presets\/([^/]+)\.json$/.exec(path);
    if (m) presets[`${m[1]}/${m[2]}`] = withMirror(p);
  }
  themeIds.splice(0, themeIds.length, ...Object.keys(rawThemes));
}

/** The theme as shown: resolved, then its preset (if named and present), then the tuning panel's edits. */
export function themeAsShown(id: string, preset?: string | null, tune?: Partial<Theme>): Theme {
  const base = resolveTheme(id);
  const withPreset = preset && presets[`${id}/${preset}`] ? deepMerge(base, presets[`${id}/${preset}`]) : base;
  return tune ? deepMerge(withPreset, tune) : withPreset;
}

/** Filled by fillThemes. */
export const themeIds: string[] = [];
