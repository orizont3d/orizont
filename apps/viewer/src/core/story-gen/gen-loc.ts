// The story generator (core/story-gen) run on the IN-MEMORY manifest of a point, no data/loc-... fetched. Pure: the
// point's synthetic place, the modules this build ships, the layout templates and the day the figures were read come
// in; a story (or the reasons there is none) comes out. No fetch, no clock, no random, no React.
//
// What it does: it runs the "First tour" template (core/loc-story.ts) only to get what the tour already knows about the
// point (its manifest, its absences), re-keys the figures a module can draw (`loc-growth` -> `growth`, `loc-buildings`
// -> `buildings`, the layer names the modules `require`), gives them to the generator's own extraction (extract.ts: the
// same exclusion rules, G1) and generates with generateStory. The same modules (the caller passes shippedOnly(...)),
// the same layouts, the same gates (gates.ts), the same Story and Play.
//
// What it holds to:
//   - it makes NO story when its inputs are missing, and says why in `absences` (never an empty reason): a layer not
//     served, a share not counted, a layer no shipped module draws, no figure that stands out;
//   - a figure reaches a line only as `{layer.key}`; its value is in the manifest returned WITH the story;
//   - the seed is `seedOf(<cell>#<alt>, GEN_LOC_VERSION)`: the same point and the same alternative give the same story.
import type { OdModule } from '../module';
import { locCellId, locStory, type LocAbsence, type LocManifestEntry, type LocStoryInput } from '../loc-story';
import type { LocPlace } from '../loc-place';
import { planetCreditKey } from '../layer-cascade/global-sources';
import type { PlanetResolution } from '../layer-cascade/planet';
import { GLOBAL_REGISTRY } from '../layer-cascade/resolve';
import { WORLDCOVER_KEYS } from '../loc-figures';
import { fnv1a, seedOf } from '../story-template/seed';
import type { Story } from '../stories';
import blocklist from './blocklist.json';
import { extractFacts, type ManifestLike, type PlaceJsonLike } from './extract';
import type { Cam, Fact, Honesty } from './fact';
import { engineFindings, g1Findings, g7Findings, g8Findings, g9Findings, g13Findings } from './gates';
import { generateStory, heroesOf, type GenInput, type GenMeta, type Layouts } from './generate';
import { DEFAULTS, extractInputOf, genModules, moduleInfosOf, themesOfPlace } from './gen-input';
import { newestExtracted } from './score';
import * as P from './phrases';

/** The adapter's version: a part of the seed. Raise it when a camera, a mapping or a text of this file changes. */
export const GEN_LOC_VERSION = 1;

/** The layers of the manifest a shipped module draws and the keys the generator may say. Metadata of the figure (the pixel
 *  size, the zoom, the number of pixels, a model's default height) is NOT a figure of the point and is never passed. Nor are
 *  `known_pct` / `modeled_pct` of the buildings: they are shares of the HEIGHT sources, and the generator's one line for a
 *  share ("the share: N %") would read as a share of the buildings, which they are not. The layer's own `count` is passed. */
export const GEN_LOC_LAYERS = {
  growth: { from: 'loc-growth', keys: ['built_pct'] },
  buildings: { from: 'loc-buildings', keys: [] },
} as const;
type GenLayer = keyof typeof GEN_LOC_LAYERS;

/** The camera of a layer's facts: the point, at the zoom and pitch of the First tour's step for that layer. */
const LAYER_CAM: Record<GenLayer, { zoom: number; bearing: number; pitch: number }> = { growth: { zoom: 14, bearing: 20, pitch: 45 }, buildings: { zoom: 15.2, bearing: 30, pitch: 55 } };

const HONESTY: Record<GenLayer, Honesty> = { growth: 'modelled', buildings: 'mixed' };

export type LocGenWhy = LocAbsence['why'] | 'no-figures' | 'no-module' | 'no-text' | 'no-hero' | 'gate' | 'not-a-point';
export interface LocGenAbsence { what: string; why: LocGenWhy; detail: { en: string; ro: string } }
/** The manifest handed to the player: the tour's entries and the generator's re-keyed ones (`extracted` = the day read). */
export type LocGenManifest = Record<string, Omit<LocManifestEntry, 'extracted'> & { extracted: string | null }>;

export interface LocGenInput extends Omit<LocStoryInput, 'modules' | 'seed'> {
  /** The modules this build ships, as the registry holds them: pass `shippedOnly(modules, publicModuleIds)` (core/story-gen/gen-input.ts). */
  modules: Record<string, OdModule>;
  /** The layout templates (tools/story-templates/layouts, layoutsOf). */
  layouts: Layouts;
  /** Which alternative of the point: 1, 2, 3... Each is another seed; the same number gives the same story. */
  alt: number;
  /** The day the figures were read, `YYYY-MM-DD`, from the caller's clock (the manifest's `extracted`); this file reads no clock. */
  readOn: string;
}

export type LocGenResult =
  | { story: Story; manifest: LocGenManifest; seed: number; meta: GenMeta; facts: Fact[]; absences: LocGenAbsence[] }
  | { none: true; absences: LocGenAbsence[] };

const both = (en: string, ro: string) => ({ en, ro });
const hex8 = (n: number) => n.toString(16).padStart(8, '0');

export function locGenerate(input: LocGenInput): LocGenResult {
  const none = (absences: LocGenAbsence[]): LocGenResult => ({ none: true, absences });
  const cell = input.cell, cellId = locCellId(cell);
  if (!cellId || !Number.isInteger(input.alt) || input.alt < 1) return none([{ what: 'point', why: 'not-a-point', detail: both('the point has no cell key, or the alternative is not 1 or more', 'punctul nu are cheie de celulă, sau alternativa nu e 1 sau mai mare') }]);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.readOn)) return none([{ what: 'date', why: 'no-figures', detail: both('the day the figures were read is not given', 'ziua în care s-au citit cifrele nu e dată') }]);

  // 1. what the First tour already knows of the point: its manifest and its absences
  const shipped = Object.values(input.modules).map((m) => ({ id: m.id, requires: m.requires }));
  const base = locStory({ ...input, modules: shipped });
  if ('skip' in base) return none([{ what: 'point', why: 'not-a-point', detail: both(base.skip, base.skip) }]);
  const absences: LocGenAbsence[] = base.absences.map((a) => ({ what: a.what, why: a.why, detail: a.detail }));
  const lp: LocPlace = input.loc;

  // 2. the manifest the generator reads: the layers a shipped module draws, with only the keys it may say
  const manifest: ManifestLike = {}, gm: LocGenManifest = {}, credits: Record<string, string> = {}, sources: { id: string; tier: string; layers: string[]; places: string[] }[] = [];
  const at = `${input.readOn}T00:00:00Z`;
  for (const layer of Object.keys(GEN_LOC_LAYERS) as GenLayer[]) {
    const { from, keys } = GEN_LOC_LAYERS[layer];
    const e = base.manifest[from] as LocManifestEntry | undefined;
    const r: PlanetResolution | undefined = lp.layers.find((x) => x.layer === layer);
    if (!e || !r || r.source !== 'planet') continue;   // not shown: the tour's absences already say why
    const stats = Object.fromEntries((keys as readonly string[]).filter((k) => typeof e.stats[k] === 'number').map((k) => [k, e.stats[k] as number]));
    const count = layer === 'buildings' && e.count > 0 ? e.count : null;
    if (!Object.keys(stats).length && count === null) {
      const t = (input.registry ?? GLOBAL_REGISTRY).layers[layer]?.title ?? { en: layer, ro: layer };
      if (!absences.some((a) => a.what.startsWith(layer) || a.what === 'building counts')) absences.push({ what: `${layer} figures`, why: 'no-figures', detail: both(`nothing was counted inside the area for ${t.en.toLowerCase()}`, `nu s-a numărat nimic în zonă pentru ${t.ro.toLowerCase()}`) });
      continue;
    }
    if (!Object.values(input.modules).some((m) => m.requires.includes(layer))) { absences.push({ what: layer, why: 'no-module', detail: both(`no module of this build draws ${layer}`, `niciun modul din acest build nu desenează ${layer}`) }); continue; }
    manifest[layer] = { source: e.source, license: e.license ?? undefined, extracted: at, ...(count !== null ? { count } : {}), stats };
    gm[layer] = { source: e.source, license: e.license, extracted: at, count: count ?? 0, stats: { ...(count !== null ? { count } : {}), ...stats } };
    credits[layer] = planetCreditKey(r);
    sources.push({ id: `planet:${r.set}`, tier: r.tier, layers: [layer], places: [lp.place.id] });
  }
  const lc = base.manifest['loc-landcover'];
  if (lc && WORLDCOVER_KEYS.some((k) => typeof lc.stats[`${k}_pct`] === 'number'))
    absences.push({ what: 'landcover', why: 'no-text', detail: both('land cover shares are counted and drawn on the map, but the tour has no words for them yet', 'ponderile acoperirii terenului sunt numărate și desenate pe hartă, dar turul nu are încă cuvinte pentru ele') });
  if (!Object.keys(manifest).length) return none([...absences, { what: 'figures', why: 'no-figures', detail: both('no figure of this point can be said: nothing was counted for a layer a shipped module draws', 'nicio cifră a acestui punct nu poate fi spusă: nu s-a numărat nimic pentru un strat desenat de un modul livrat') }]);

  // 3. the facts: the generator's own extraction (G1), the camera and the honesty the point gives. The name in the texts is
  //    the nearest town's, else "this point": a coordinate pair is a place's name, never a figure typed into a line.
  const placeName = lp.nearest ? { en: lp.place.name.en, ro: lp.place.name.ro } : both('this point', 'acest punct');
  const placeJson: PlaceJsonLike & { name: { en: string; ro: string }; center: [number, number]; camera: { zoom: number; pitch: number; bearing: number }; sources: Record<string, unknown> } = {
    id: lp.place.id, type: 'zona', modules: [], name: placeName, center: lp.place.center, camera: { ...lp.place.camera }, sources: lp.place.sources as Record<string, unknown>,
  };
  const ex = extractFacts(extractInputOf({ place: lp.place.id, manifest, sources: { sources }, modules: moduleInfosOf(input.modules, () => false), stories: [], placeJson, withheld: null, rejected: [] }, DEFAULTS));
  const [lon, lat] = lp.place.center;
  const facts: Fact[] = ex.facts.map((f) => {
    const l = f.layer as GenLayer, c = LAYER_CAM[l];
    const cam: Cam = [lon, lat, c.zoom, c.bearing, c.pitch];
    return { ...f, cam, t: base.story.t ?? null, honesty: f.kind === 'count' ? f.honesty : HONESTY[l] };
  });
  for (const x of ex.excluded) if (x.reason !== 'year-key') absences.push({ what: `${x.layer}.${x.key}`, why: 'no-figures', detail: both(`left out by the generator's rule: ${x.reason}`, `lăsat deoparte de regula generatorului: ${x.reason}`) });
  const gin: GenInput = {
    place: { id: lp.place.id, name: placeName, center: lp.place.center, camera: { ...lp.place.camera }, layerCredits: credits, sources: placeJson.sources },
    facts, asOf: newestExtracted(facts), modules: genModules(input.modules), manifest, manifestDigest: `fnv1a:${hex8(fnv1a(JSON.stringify(manifest)))}`,
    layouts: input.layouts, stories: [], storyRefs: {},
    ...themesOfPlace(lp.place.id), heroEffect: DEFAULTS.heroEffect, aboutLine: DEFAULTS.aboutLine,
  };
  if (!heroesOf(gin).length) {
    const noText = [...new Set(facts.filter((f) => f.module && !P.MODULE_TEXT[f.module]).map((f) => f.module as string))];
    return none([...absences, noText.length
      ? { what: 'hero', why: 'no-text', detail: both(`no words exist for the module ${noText.join(', ')}`, `nu există cuvinte pentru modulul ${noText.join(', ')}`) }
      : { what: 'hero', why: 'no-hero', detail: both('no figure of this point stands out enough to tell (the generator needs a score of 3.0, spec 3.2)', 'nicio cifră a acestui punct nu iese destul în evidență ca s-o povestim (generatorul cere scor 3,0, spec 3.2)') }]);
  }

  // 4. the story, then the gates: nothing that fails one is handed back
  const seed = seedOf(`${cell}#${input.alt}`, GEN_LOC_VERSION);
  const r = generateStory(gin, seed);
  const found = [
    ...r.problems, ...engineFindings(r.story, r.meta), ...g1Findings(r.meta, facts, { withheld: null, blocklist, freeApp: DEFAULTS.freeAppAdmitsB }),
    ...g7Findings(r.story), ...g8Findings(r.story, r.meta), ...g9Findings(r.story, gin.themes ?? []), ...g13Findings(r.story), ...typedFigures(r.story),
  ];
  if (found.length) return none([...absences, ...found.map((f): LocGenAbsence => ({ what: 'story', why: 'gate', detail: both(f, f) }))]);
  const story = { ...r.story, id: `mine-loc-gen-${cellId}-${input.alt}` } as unknown as Story;
  return { story: JSON.parse(JSON.stringify(story)) as Story, manifest: { ...base.manifest, ...gm } as LocGenManifest, seed, meta: r.meta, facts, absences };
}

/** G2 on a point: no digit stands in a text outside a `{layer.key}` token (every number is a token of the manifest). */
export function typedFigures(story: Record<string, unknown>): string[] {
  const out: string[] = [];
  const walk = (v: unknown, where: string) => {
    if (typeof v === 'string') { if (/\d/.test(v.replace(/\{[^}]*\}/g, ' '))) out.push(`G2: a typed digit in ${where}: ${v}`); return; }
    if (Array.isArray(v)) { v.forEach((x, i) => walk(x, `${where}[${i}]`)); return; }
    if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (typeof x === 'string' ? k === 'en' || k === 'ro' : typeof x === 'object') walk(x, `${where}.${k}`);
  };
  const s = story as { title?: unknown; objective?: unknown; cover?: unknown; steps?: Record<string, unknown>[] };
  walk(s.title, 'title'); walk(s.objective, 'objective'); walk(s.cover, 'cover');
  (s.steps ?? []).forEach((st, i) => {
    for (const k of ['text', 'short', 'title', 'chapter', 'chartHeadline', 'chartDek', 'kitCard']) if (st[k] !== undefined) walk(st[k], `step ${i + 1} ${k}`);
    if (st.figure) walk((st.figure as { label?: unknown }).label, `step ${i + 1} figure label`);
  });
  return out;
}
