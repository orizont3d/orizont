// The breakpoint names of the stylesheets (`@media (--md-down)`, src/core/breakpoints.ts) written out at build time.
// Only the `@media` preludes change; the output is the same text the numbers would have given.
import { readFile } from 'node:fs/promises';
import { expandCustomMedia } from '../src/core/breakpoints.ts';

const CSS = /\.css(\?|$)/;
// `?raw` hands the file to a script as text: the text stays as written.
const RAW = /[?&]raw\b/;

/** The Vite plugin: before Vite's own CSS step, so the minifier and the dev server both get plain media queries. */
export function customMedia(): { name: string; enforce: 'pre'; transform(code: string, id: string): { code: string; map: null } | null } {
  return {
    name: 'od-custom-media',
    enforce: 'pre',
    transform(code, id) {
      if (!CSS.test(id) || RAW.test(id) || !code.includes('@media')) return null;
      const out = expandCustomMedia(code, id);
      return out === code ? null : { code: out, map: null };
    },
  };
}

interface EsbuildLike { onLoad(o: { filter: RegExp }, cb: (a: { path: string }) => Promise<{ contents: string; loader: 'css' }>): void }

/** The esbuild plugin: every stylesheet of the bundle read, expanded and handed back as CSS. */
export function customMediaEsbuild(): { name: string; setup(build: EsbuildLike): void } {
  return {
    name: 'od-custom-media',
    setup(build) {
      build.onLoad({ filter: /\.css$/ }, async ({ path }) => ({ contents: expandCustomMedia(await readFile(path, 'utf8'), path), loader: 'css' }));
    },
  };
}
