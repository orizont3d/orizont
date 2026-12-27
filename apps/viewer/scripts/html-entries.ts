// The html pages an app built on the viewer adds to it (`htmlEntries` of createViewerConfig, scripts/viewer-config.ts): a
// name -> an html file anywhere on the disk. The page is served at /<name>.html and built as <name>.html, as if it stood
// in the viewer's folder; the scripts it names by a relative path are read from its own folder. The name `index` takes
// the place of the viewer's own page.
import { readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

export type HtmlEntries = Record<string, string>;

/** `html` with the relative `src` of its scripts rewritten by `to` (from the script's absolute path). Pure. */
export const withScripts = (html: string, dir: string, to: (file: string) => string): string =>
  html.replace(/(<script\b[^>]*\bsrc=")(\.{1,2}\/[^"]+)(")/g, (_w, before: string, src: string, after: string) => `${before}${to(resolve(dir, src))}${after}`);

interface Server {
  middlewares: { use(fn: (req: { url?: string }, res: { setHeader(k: string, v: string): void; end(body: string): void }, next: (e?: unknown) => void) => void): void };
  transformIndexHtml(url: string, html: string): Promise<string>;
}

/** The build's inputs for the pages (`viewer`: Vite's root). */
export const htmlInputs = (viewer: string, pages: HtmlEntries): Record<string, string> => Object.fromEntries(Object.keys(pages).map((n) => [n, join(viewer, `${n}.html`)]));

/** The plugin. Typed loosely: this file imports nothing of Vite. */
export function htmlEntries(viewer: string, pages: HtmlEntries): { name: string; enforce: 'pre'; resolveId(id: string): string | null; load(id: string): string | null; configureServer(server: Server): void } {
  const byPath = new Map(Object.entries(pages).map(([n, file]) => [join(viewer, `${n}.html`), file]));
  const read = (file: string, to: (f: string) => string) => withScripts(readFileSync(file, 'utf8'), dirname(file), to);
  return {
    name: 'od-html-entries',
    enforce: 'pre',
    resolveId: (id) => (byPath.has(id) ? id : null),
    load(id) {
      const file = byPath.get(id.split('?')[0]);
      return file ? read(file, (f) => { const r = relative(viewer, f).split(sep).join('/'); return r.startsWith('.') ? r : `./${r}`; }) : null;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '/').split('?')[0];
        const file = byPath.get(join(viewer, path === '/' ? '/index.html' : path));
        if (!file) return next();
        server.transformIndexHtml(req.url ?? '/', read(file, (f) => `/@fs${f}`)).then((html) => { res.setHeader('Content-Type', 'text/html'); res.end(html); }, next);
      });
    },
  };
}
