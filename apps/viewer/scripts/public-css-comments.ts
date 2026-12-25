// The public build: the stylesheets written as text in a script (src/ui/simple-ui-css.ts, installed as a style element)
// leave without their comments. A comment of a .css file goes at the minify step; one inside a script's string would
// ship as written, and these name the work behind each rule. The rules themselves are unchanged.
import type { Plugin } from 'vite';

export const CSS_IN_SCRIPT = /[\\/]src[\\/]ui[\\/]simple-ui-css\.ts$/;
/** The source without its block comments (the module's comments are all CSS ones: its own notes are `//` lines). */
export const dropBlockComments = (code: string): string => code.replace(/\/\*[\s\S]*?\*\//g, '');

export function publicCssComments(): Plugin {
  return {
    name: 'public-css-comments', enforce: 'pre',
    transform(code, id) { return CSS_IN_SCRIPT.test(id.split('?')[0]!) ? { code: dropBlockComments(code), map: null } : null; },
  };
}
