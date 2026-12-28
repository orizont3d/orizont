// The stories a gate checks. By default the published ones (published-stories.json), as the public build ships them
// (public-story-cut.ts); a listed story without a file is a problem. With `--here` (or `--here=<folder>`) every story
// file of this checkout's stories/ (or of the folder), as it is: for a checkout that holds some of the stories. Either
// way, no story at all is a problem.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { publicStory } from './public-story-cut.ts';

export interface GateStories { stories: { id: string; file: Record<string, unknown> }[]; missing: string[] }
const read = (f: string) => JSON.parse(readFileSync(f, 'utf8')) as Record<string, unknown>;

export function gateStories(root: string, argv: string[], listFile = resolve(import.meta.dirname, 'published-stories.json')): GateStories {
  const here = argv.find((a) => a === '--here' || a.startsWith('--here='));
  const missing: string[] = [];
  let stories: GateStories['stories'] = [];
  if (here) {
    const dir = here.includes('=') ? resolve(here.slice(here.indexOf('=') + 1)) : join(root, 'stories');
    const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : [];
    stories = files.map((f) => { const file = read(join(dir, f)); return { id: String(file.id ?? f), file }; });
  } else {
    const listed = (read(listFile) as { stories: Record<string, unknown> | string[] }).stories;
    // plus any story named on the command line (one not published yet)
    for (const id of new Set([...(Array.isArray(listed) ? listed : Object.keys(listed)), ...argv.filter((a) => !a.startsWith('-'))])) {
      const src = join(root, 'stories', `${id}.json`);
      if (!existsSync(src)) { missing.push(`${id}: published, but there is no story file`); continue; }
      stories.push({ id, file: publicStory(root, read(src)).story });
    }
  }
  if (!stories.length && !missing.length) missing.push('no story to check');
  return { stories, missing };
}
