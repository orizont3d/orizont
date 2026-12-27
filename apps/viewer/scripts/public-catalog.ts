// In the public build (VITE_PUBLIC=1) the places outside Romania and their stories are not in the bundle at all, not
// only hidden. Every `import.meta.glob` whose pattern reaches places/ or stories/ gets, before Vite expands it, one
// negative pattern per left-out place and per left-out story, by EXACT name: places/*/place.json
// ->!places/bucuresti/place.json; stories/*.json ->!stories/01-copacii-bucuresti.json; stories/thumbs/steps/*/... ->
// the same id. A story of a foreign place always names it in its id (checked by foreignStoriesNamed below and its
// test). Left out = every place except PUBLIC_PLACES and the zones their launch stories step into.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

export const HELD_STORIES = [
  '01-copacii-manhattan', '03-poligoanele-manhattan', '04-clustere-manhattan', '08-utopia-manhattan', '09-urban-rural-manhattan',
  '12-energia-manhattan', '14-borges-manhattan', '21-osm-manhattan', '23-gust-manhattan',
  '00-unirea-1-dec',
];

/** Places that never enter the public build, not even as the zone of a story. Checked by check-public-dist.mjs (a FAIL
 *  when one of them, or a story playing in it, is in the build). */
export const PRIVATE_PLACES = ['unire-1918'];

export const HELD_THEMES = ['ilustrata-axo', 'ilustrata-proprietate'];

/** The ONLY places of the public build at launch. Every other place (the Romanian cities, Bristol, the regions) stays
 *  private, its stories with it. */
export const PUBLIC_PLACES = ['cluj-napoca'];

const readJson = <T>(path: string): T | null => { try { return JSON.parse(readFileSync(path, 'utf8')) as T; } catch { return null; } };

/** The stories the public build may carry, each with its proof of publication. A story of a public place or zone that
 *  is not on the list is left out by its exact id. */
export const PUBLISHED: string[] = Object.keys(readJson<{ stories: Record<string, unknown> }>(join(import.meta.dirname, 'published-stories.json'))?.stories ?? {});

/** The stories of the folder whose place is public (or a zone of a published story) and that have no proof of publication. */
export function unpublishedStories(storiesDir: string, kept: string[], published: string[] = PUBLISHED): string[] {
  return readdirSync(storiesDir).filter((f) => f.endsWith('.json')).flatMap((f) => {
    const s = readJson<{ id?: string; place?: string }>(join(storiesDir, f));
    const id = s?.id ?? f.replace(/\.json$/, '');
    return s && kept.includes(s.place ?? '') && !published.includes(id) ? [id] : [];
  }).sort();
}

/** The zones of the published stories: a place a published story steps into (a step's own `place`, 21-osm-cluj-v6 in
 *  cheile-aiudului) or plays in (09-urban-rural-floresti in floresti; never a PRIVATE_PLACES one): in the build, not listed as places, opened only
 *  by their story. */
export function publicZones(placesDir: string, storiesDir: string, allowed: string[] = PUBLIC_PLACES, published: string[] = PUBLISHED): string[] {
  const zones = new Set<string>();
  const zone = (p?: string) => { if (p && !allowed.includes(p) && !PRIVATE_PLACES.includes(p) && existsSync(join(placesDir, p, 'place.json'))) zones.add(p); };
  for (const f of readdirSync(storiesDir).filter((x) => x.endsWith('.json'))) {
    const s = readJson<{ id?: string; place?: string; steps?: { place?: string }[] }>(join(storiesDir, f));
    if (!s || HELD_STORIES.includes(s.id ?? '') || !published.includes(s.id ?? '')) continue;
    zone(s.place);
    for (const st of s.steps ?? []) zone(st.place);
  }
  return [...zones].sort();
}

export function foreignPlaces(placesDir: string, allowed: string[] = PUBLIC_PLACES, storiesDir = join(placesDir, '..', 'stories')): string[] {
  const keep = new Set([...allowed, ...(existsSync(storiesDir) ? publicZones(placesDir, storiesDir, allowed) : [])]);
  return readdirSync(placesDir).filter((d) => !keep.has(d)).filter((d) => existsSync(join(placesDir, d, 'place.json'))).sort();
}

/** The stories of a foreign place whose id does not name the place (each one would slip through the patterns). */
export function foreignStoriesUnnamed(storiesDir: string, foreign: string[]): string[] {
  return readdirSync(storiesDir).filter((f) => f.endsWith('.json')).flatMap((f) => {
    try { const s = JSON.parse(readFileSync(join(storiesDir, f), 'utf8')) as { id?: string; place?: string }; return s.place && foreign.includes(s.place) && !foreign.some((p) => (s.id ?? '').includes(p)) ? [s.id ?? f] : []; } catch { return []; }
  });
}

/** The stories left out of the public build: those of a foreign place and those with a step in one (00-teaser-cluj). */
export function foreignStories(storiesDir: string, foreign: string[]): string[] {
  return readdirSync(storiesDir).filter((f) => f.endsWith('.json')).flatMap((f) => {
    try {
      const s = JSON.parse(readFileSync(join(storiesDir, f), 'utf8')) as { id?: string; place?: string; steps?: { place?: string }[] };
      return foreign.includes(s.place ?? '') || (s.steps ?? []).some((st) => foreign.includes(st.place ?? '')) ? [s.id ?? f.replace(/\.json$/, '')] : [];
    } catch { return []; }
  }).sort();
}

export const PUBLIC_DAYS: Record<string, string[]> = { manhattan: ['02', '05', '06', '07', '10', '11', '18', '20', '22', '24', '27'] };

/** The internal stories (demos, spares, labs): an id or a file name starting with `lab-` or `00-`. Never public. */
export const INTERNAL_STORY = /^(lab-|00-)/;

/** The internal stories in the folder, by id. */
export function internalStories(storiesDir: string): string[] {
  return readdirSync(storiesDir).filter((f) => f.endsWith('.json')).flatMap((f) => {
    let id = f.replace(/\.json$/, '');
    try { id = (JSON.parse(readFileSync(join(storiesDir, f), 'utf8')) as { id?: string }).id ?? id; } catch { /* the file name stands */ }
    // a published one is not internal, nor a held one
    return (INTERNAL_STORY.test(id) || INTERNAL_STORY.test(f)) && !PUBLISHED.includes(id) && !HELD_STORIES.includes(id) ? [id] : [];
  }).sort();
}

/** Every story id the public build leaves out: foreign places, stories with a step in one, the held ones, the internal
 *  ones and those of a kept place without a proof of publication. */
export function publicLeftOut(storiesDir: string, placesDir: string): string[] {
  const kept = [...PUBLIC_PLACES, ...publicZones(placesDir, storiesDir)];
  return [...new Set([...foreignStories(storiesDir, foreignPlaces(placesDir, PUBLIC_PLACES, storiesDir)), ...HELD_STORIES, ...internalStories(storiesDir), ...unpublishedStories(storiesDir, kept)])].sort();
}

export function offLaunchList(storiesDir: string): string[] {
  return readdirSync(storiesDir).filter((f) => f.endsWith('.json')).flatMap((f) => {
    try {
      const s = JSON.parse(readFileSync(join(storiesDir, f), 'utf8')) as { id?: string; place?: string };
      const days = PUBLIC_DAYS[s.place ?? ''];
      const id = s.id ?? f.replace(/\.json$/, '');
      return days && !HELD_STORIES.includes(id) && !days.includes(id.slice(0, 2)) ? [id] : [];
    } catch { return []; }
  }).sort();
}

const DATA = /(^|\/)(places|stories|themes)\//;

/** The source with every data glob extended by the foreign places' negative patterns. Pure (for the test). */
export function withoutForeign(code: string, foreign: string[], stories: string[] = [], themes: string[] = []): string {
  if ((!foreign.length && !themes.length) || !code.includes('import.meta.glob')) return code;
  // import.meta.glob<T>( 'one' | ['a', 'b'] , ...); the type argument nests one level at most and holds no `<` of its
  // own outside a nested pair, which keeps the match linear on any text
  return code.replace(/import\.meta\.glob(<[^<>(]*(?:<[^<>]*>[^<>(]*)*>)?\(\s*(\[[^\]]*\]|'[^']*'|"[^"]*")/g, (whole, generic: string | undefined, arg: string) => {
    const pats = [...arg.matchAll(/'([^']*)'|"([^"]*)"/g)].map((m) => m[1] ?? m[2]);
    const pos = pats.filter((p) => !p.startsWith('!') && DATA.test(p) && p.includes('*'));
    if (!pos.length) return whole;
    // Exact names only (a place's folder, a story's id), never `*<place>*`, which would also drop a kept story that
    // contains the name (24-trafic-floresti-cluj with floresti left out)
    const exact = (p: string, id: string) => `!${p.replace(/(^|[^*])\*(?!\*)/, (_m, pre: string) => `${pre}${id}`)}`;
    const isStories = (p: string) => /(^|\/)stories\//.test(p);
    const isThemes = (p: string) => /(^|\/)themes\//.test(p);
    const isPlaces = (p: string) => !isStories(p) && !isThemes(p);
    const extra = [...pos.filter(isPlaces).flatMap((p) => foreign.map((f) => exact(p, f))), ...pos.filter(isStories).flatMap((p) => stories.map((id) => exact(p, id))), ...pos.filter(isThemes).flatMap((p) => themes.map((id) => exact(p, id)))];
    if (!extra.length) return whole;
    return `import.meta.glob${generic ?? ''}(${JSON.stringify([...pats, ...extra])}`;
  });
}

export function publicCatalog(placesDir: string, storiesDir: string): Plugin {
  const foreign = foreignPlaces(placesDir, PUBLIC_PLACES, storiesDir);
  const unnamed = foreignStoriesUnnamed(storiesDir, foreign);
  const visiting = publicLeftOut(storiesDir, placesDir);
  const off = offLaunchList(storiesDir);
  return {
    name: 'od-public-catalog',
    enforce: 'pre',
    buildStart() {
      if (off.length) this.error(`public catalog: stories of a launch place whose day is not on its launch list (hold them in HELD_STORIES or add the day to PUBLIC_DAYS): ${off.join(', ')}`);
      // a story of a left-out place whose id does not name it (00-hazard-vrancea-...) is dropped by its exact id
      if (unnamed.some((id) => !visiting.includes(id))) this.error(`public catalog: stories of a left-out place not dropped: ${unnamed.filter((id) => !visiting.includes(id)).join(', ')}`);
      this.warn(`public build: only ${PUBLIC_PLACES.join(', ')} (+ zones ${publicZones(placesDir, storiesDir).join(', ') || 'none'}); places left out: ${foreign.join(', ')}; with a step in one or held from the launch: ${visiting.filter((id) => !foreign.some((f) => id.includes(f))).join(', ') || 'none'}`);
    },
    transform(code, id) {
      if (id.includes('node_modules') || !/\.(t|j)sx?$/.test(id.split('?')[0])) return null;
      const out = withoutForeign(code, foreign, visiting, HELD_THEMES);
      return out === code ? null : { code: out, map: null };
    },
  };
}
