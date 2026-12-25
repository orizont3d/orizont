// The public build's JS and CSS, what the first screen loads, and the limits that keep it from growing unseen. Pure
// parts (for bundle-public.test.ts); scripts/bundle-public.mjs reads dist-public and applies them.

/** The files index.html asks for before anything runs: the module entry, the preloaded modules, the stylesheets. */
export function htmlAssets(html) {
  const out = new Set();
  for (const m of html.matchAll(/<script[^>]*type="module"[^>]*src="([^"]+)"/g)) out.add(m[1]);
  for (const m of html.matchAll(/<link[^>]*rel="(?:modulepreload|stylesheet)"[^>]*href="([^"]+)"/g)) out.add(m[1]);
  for (const m of html.matchAll(/<link[^>]*href="([^"]+)"[^>]*rel="(?:modulepreload|stylesheet)"/g)) out.add(m[1]);
  return [...out].filter((u) => !/^https?:/.test(u)).map((u) => u.replace(/^\.?\//, ''));
}

/** The chunks a minified chunk imports statically (`from"./x.js"`, `import"./x.js"`), as asset paths. */
export function staticImports(code, dir = 'assets/') {
  const out = new Set();
  for (const m of code.matchAll(/(?:from|import)\s*["'](\.\/[^"']+\.js)["']/g)) out.add(dir + m[1].slice(2));
  return [...out];
}

/** The first screen: the HTML's assets, the chunks they import statically, and the chunks named in `eager` (the
 *  content chunk main.tsx imports before the first render), with their static imports. */
export function firstScreen(html, read, eager = []) {
  const seen = new Set();
  const visit = (f) => {
    if (seen.has(f)) return;
    seen.add(f);
    if (f.endsWith('.js')) { const code = read(f); if (code !== null) for (const d of staticImports(code)) visit(d); }
  };
  for (const f of htmlAssets(html)) visit(f);
  for (const f of eager) visit(f);
  return [...seen].sort();
}

/** The limits: today's measure plus 5 %, rounded up to the KB. */
export const limitOf = (bytes) => Math.ceil((bytes * 1.05) / 1024) * 1024;

/** Each measure against its limit: the ones over, as lines. */
export function overLimits(measured, limits) {
  return Object.entries(limits).filter(([k, v]) => (measured[k] ?? 0) > v).map(([k, v]) => `${k}: ${(measured[k] / 1024).toFixed(0)} KB gzip > ${(v / 1024).toFixed(0)} KB`);
}

/** The chunks the first screen must not load. three.js (only the 3D layers and the start globe's own scene need them,
 *  both loaded on demand), the story effects (the clip's look, the Video's drawings, the walk, the watercolour paper),
 *  and React's server renderer (the landmark icons, drawn once). */
export const NOT_FIRST = [/^assets\/three\.module-/, /^assets\/clip-fx-/, /^assets\/end-silhouette-draw-/, /^assets\/draw-walk-/, /^assets\/server\.browser-/, /^assets\/WalkOverlay-/, /^assets\/WatercolourPaper-/];

/** The first-screen files that are on that list, as lines. */
export const notFirstHits = (first, rules = NOT_FIRST) => first.filter((f) => rules.some((r) => r.test(f)));

/** Each rule must still name a chunk the build makes (a renamed chunk would make the rule pass for nothing). */
export const staleRules = (all, rules = NOT_FIRST) => rules.filter((r) => !all.some((f) => r.test(f))).map(String);

