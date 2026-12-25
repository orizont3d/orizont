
export const BP = { medium: 600, expanded: 840, large: 1200, xlarge: 1600 } as const;
export type Breakpoint = keyof typeof BP;

/** `(max-width: <n - 0.02>px)`: every class under `k`. */
export const below = (k: Breakpoint): string => `(max-width: ${BP[k] - 0.02}px)`;
/** `(min-width: <n>px)`: `k` and every class above it. */
export const from = (k: Breakpoint): string => `(min-width: ${BP[k]}px)`;

/** The custom media names of the stylesheets, and what each one means. */
export const CUSTOM_MEDIA = {
  '--compact': below('medium'),
  '--below-expanded': below('expanded'),
  '--below-large': below('large'),
  '--below-xlarge': below('xlarge'),
  '--medium-up': from('medium'),
  '--expanded-up': from('expanded'),
  '--large-up': from('large'),
  '--xlarge': from('xlarge'),
  '--large': `${from('large')} and ${below('xlarge')}`,
} as const;
export type CustomMedia = keyof typeof CUSTOM_MEDIA;

/** The media condition of a name, for `matchMedia` and for style text written in a script. */
export const media = (name: CustomMedia): string => CUSTOM_MEDIA[name];

/** A window or container this wide is in a class under `k` (the same edge as `below`). */
export const isBelow = (width: number, k: Breakpoint): boolean => width < BP[k];

/** The stylesheet with every `(--name)` of an `@media` prelude written out. An unknown name fails loudly (a rule that
 *  silently never applies is the failure this file exists to prevent). */
export function expandCustomMedia(css: string, file = 'stylesheet'): string {
  return css.replace(/@media([^{};]*)\{/g, (whole, prelude: string) => {
    if (!prelude.includes('(--')) return whole;
    const out = prelude.replace(/\((--[\w-]+)\)/g, (_m, name: string) => {
      const value = (CUSTOM_MEDIA as Record<string, string>)[name];
      if (!value) throw new Error(`${file}: unknown custom media ${name} (the names: ${Object.keys(CUSTOM_MEDIA).join(', ')}; src/core/breakpoints.ts)`);
      return value;
    });
    return `@media${out}{`;
  });
}
