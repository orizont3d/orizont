// P5 of the story generator (spec 7): a generated story in the viewer, `?f=generator&gen=<seed>` (and `place=manhattan`;
// Cluj-Napoca otherwise). OFF for every visitor: without the flag nothing is read, nothing is loaded, the app is as
// before. With it, the generator's own chunk (core/story-gen/gen-browser.ts) is loaded lazily and builds the story in
// memory from the same files the CLI reads; nothing is written. Never in the public build (the generator's themes and
// the private modules are not there). The link is read once as the app loads (app/link-flags.ts), before the app
// rewrites it.
export const GENERATOR_FLAG_ID = 'generator';
export const GEN_PLACES = ['cluj-napoca', 'manhattan'] as const;
export const GENERATOR_FLAG: { enabled: boolean; seed: number | null; place: (typeof GEN_PLACES)[number]; rewrite: string | null; pub: boolean; theme: string | null } = { enabled: false, seed: null, place: 'cluj-napoca', rewrite: null, pub: false, theme: null };

/** True when the query string carries `f=generator` (alone, repeated or in a comma list). */
export function generatorOn(search: string): boolean {
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim()).includes(GENERATOR_FLAG_ID);
}

/** The seed and place a link asks for: `gen=<seed>` (an integer from 1), `place=` one of the two places. */
export function genAsked(search: string): { seed: number | null; place: (typeof GEN_PLACES)[number] } {
  const q = new URLSearchParams(search), raw = q.get('gen') ?? '', seed = /^[1-9]\d{0,9}$/.test(raw) ? Number(raw) : null;
  const p = q.get('place');
  return { seed: seed !== null && seed <= 2 ** 31 ? seed : null, place: p === 'manhattan' ? 'manhattan' : 'cluj-napoca' };
}

/** The rewrite pilot: `rescriere=<published story id>` with `gen=<seed>` tells that published story again with the
 *  engine (core/story-gen/rewrite.ts), in memory. A story id as the files name it, else null. */
export function rewriteAsked(search: string): string | null {
  const r = new URLSearchParams(search).get('rescriere') ?? '';
  return /^\d\d-[a-z0-9-]{1,80}$/.test(r) ? r : null;
}

/** `genpub=1` with `gen=<seed>`: in a dev / private build, the generator picks only the public modules
 *  (core/story-gen/public-modules.json, the CLI's `--public` set), so seed N is the story the public build would show. */
export function genPubAsked(search: string): boolean {
  return new URLSearchParams(search).get('genpub') === '1';
}

/** `gentheme=<theme id>` with `gen=<seed>`: the story in that theme instead of the one the seed draws. A theme id as
 *  the files name it, else null; an unknown id is the app's usual missing-theme case. */
export function genThemeAsked(search: string): string | null {
  const t = new URLSearchParams(search).get('gentheme') ?? '';
  return /^[a-z0-9][a-z0-9-]{0,60}$/.test(t) ? t : null;
}

/** Read once from the link: on only with the flag. */
export function readGeneratorFlag(search: string) {
  GENERATOR_FLAG.enabled = generatorOn(search);
  const a = GENERATOR_FLAG.enabled ? genAsked(search) : { seed: null, place: 'cluj-napoca' as const };
  GENERATOR_FLAG.seed = a.seed; GENERATOR_FLAG.place = a.place;
  GENERATOR_FLAG.rewrite = GENERATOR_FLAG.enabled ? rewriteAsked(search) : null;
  GENERATOR_FLAG.pub = GENERATOR_FLAG.enabled && genPubAsked(search);
  GENERATOR_FLAG.theme = GENERATOR_FLAG.enabled ? genThemeAsked(search) : null;
}
