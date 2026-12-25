// Two rules of the public build on its words, the pure parts (for check-public-words.test.ts);
// scripts/check-public-dist.mjs reads dist-public and applies them.
//   1. the app's name is MapTheClouds Map Stories: "Open City" written as two words is the old name, in no shipped text file;
//   2. no unfilled placeholder ([DENUMIRE PFA], [CUI], [NR. ORC]) in an html page.

/** The shipped files read as text by the old-name rule. */
export const TEXT_FILE = /\.(js|mjs|css|html|json|txt|xml|svg|webmanifest)$/;

/** "Open City" as two words: case-sensitive, on word boundaries ("OpenCity" and "open city data" do not match). */
const OLD_NAME = /\bOpen City\b/g;

/** Each "Open City" in a text, with a few characters around it for the report. */
export function oldNameIn(text) {
  return [...text.matchAll(OLD_NAME)].map((m) => text.slice(Math.max(0, m.index - 20), m.index + m[0].length + 20).replace(/\s+/g, ' ').trim());
}

/** What a visitor reads in an html page: its text and its attribute values, without the scripts, the styles and the
 *  comments (a script's `[A-Z]` in a regular expression or a style's `[lang]` selector is not a placeholder). */
export function htmlWords(html) {
  return html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, ' ');
}

/** The unfilled placeholders of an html page: a square bracket opened on a capital letter ("[CUI]", "[NR. ORC]"). */
export function placeholdersIn(html) {
  return [...htmlWords(html).matchAll(/\[[A-Z][^\]<>\n]{0,40}\]?/g)].map((m) => m[0]);
}

/** Both rules over a build's files ({ path: text }): the lines that fail, empty when the build is clean. */
export function wordProblems(files) {
  const out = { oldName: [], placeholders: [] };
  for (const [path, text] of Object.entries(files)) {
    if (TEXT_FILE.test(path)) { const hits = oldNameIn(text); if (hits.length) out.oldName.push(`${path} (${hits.length}): ${JSON.stringify(hits[0])}`); }
    if (path.endsWith('.html')) { const hits = placeholdersIn(text); if (hits.length) out.placeholders.push(`${path}: ${[...new Set(hits)].join(' ')}`); }
  }
  return out;
}
