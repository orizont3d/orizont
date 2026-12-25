// The three MAIN themes of the public launch build, the ones held to "no bugs" with no dated exception
// (core/main-themes.test.ts). Three product classes, Clear / Night / Expressive, every fix in the base reaching all of
// them. Which theme stands for each class is read from the launch build:
//  - clear: `civic`, the default theme of both public places (places/cluj-napoca and places/manhattan, `defaultTheme`),
//    the root every other theme extends;
//  - night: `noapte`, the theme of the start globe and the home flight (core/initial-state.ts, App.tsx goHome) and of 22
//    of the 56 public launch stories;
//    `zi-copaci` also extends).
// Pure data; no theme file changes because of this list.

export type ThemeClass = 'clear' | 'night' | 'expressive';

export interface MainTheme {
  cls: ThemeClass;
  id: string;
  /** Where the choice comes from. */
  source: string;
}

export const MAIN_THEMES: readonly MainTheme[] = [
  { cls: 'clear', id: 'civic', source: 'defaultTheme of places/cluj-napoca and places/manhattan (the public places)' },
  { cls: 'night', id: 'noapte', source: 'the start globe and home theme (core/initial-state.ts); 22 of the 56 launch stories' },
  { cls: 'expressive', id: 'realism-max-cluj', source: 'not decided yet: the next most used family of the launch stories (4)' },
];

export const MAIN_THEME_IDS: readonly string[] = MAIN_THEMES.map((t) => t.id);

/** The `extends` chain of a theme, the theme first, the root last. */
export function themeChain(id: string, raw: (id: string) => { extends?: string | null } | undefined): string[] {
  const out = [id];
  for (let t = raw(id); t?.extends; t = raw(t.extends)) {
    if (out.includes(t.extends)) throw new Error(`Theme cycle: ${[...out, t.extends].join(' -> ')}`);
    out.push(t.extends);
  }
  return out;
}

/** Leaves of `child` that repeat what its resolved parent already gives (the same JSON value at the same path): values
 *  that belong to the base, so a fix made there reaches the child too. Paths are dotted; arrays are leaves. */
export function repeatedLeaves(child: unknown, parent: unknown, path = ''): string[] {
  const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
  if (!isObj(child)) return JSON.stringify(child) === JSON.stringify(parent) ? [path] : [];
  const out: string[] = [];
  for (const [k, v] of Object.entries(child)) out.push(...repeatedLeaves(v, isObj(parent) ? parent[k] : undefined, path ? `${path}.${k}` : k));
  return out;
}
