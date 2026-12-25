// "Why this map?": `virtual:od-story-decisions`, the day's cartographic decision of each published story, picked at
// build time from stories/decisions/30-decisions.json by an allow-list (scripts/story-decisions-lib.mjs: the day and
// the decision in each language, nothing else). The stories are the published ones (scripts/published-stories.json),
// less those the public build leaves out (public-catalog.ts publicLeftOut: held, internal, other places). The same in
// every build, so the dev server shows what the public build ships. Without the decisions file the module is an empty
// table. `npm run check:public` scans dist-public for every internal value of the file
// (scripts/check-public-decisions.mjs).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { PUBLISHED, publicLeftOut } from './public-catalog.ts';
import { pickDecisions, storyIdReader, type PublicDecision } from './story-decisions-lib.mjs';

export const DECISIONS_ID = 'virtual:od-story-decisions';
const RESOLVED = '\0od-story-decisions';
export const DECISIONS_FILE = 'stories/decisions/30-decisions.json';

/** The table the app receives, from the repository at `root`. */
export function storyDecisions(root: string, published: string[] = PUBLISHED): Record<string, PublicDecision> {
  const file = join(root, DECISIONS_FILE);
  if (!existsSync(file)) return {};
  const left = new Set(publicLeftOut(join(root, 'stories'), join(root, 'places')));
  return pickDecisions(JSON.parse(readFileSync(file, 'utf8')), published.filter((id) => !left.has(id)), storyIdReader(root));
}

export function storyDecisionsPlugin(root: string): Plugin {
  return {
    name: 'od-story-decisions',
    resolveId: (id) => (id === DECISIONS_ID ? RESOLVED : null),
    load(id) {
      if (id !== RESOLVED) return null;
      const file = join(root, DECISIONS_FILE);
      if (existsSync(file)) this.addWatchFile(file);
      return `// picked at build time (scripts/story-decisions-plugin.ts): per published story, the day and its decision\nexport const decisions = ${JSON.stringify(storyDecisions(root))};\n`;
    },
  };
}
