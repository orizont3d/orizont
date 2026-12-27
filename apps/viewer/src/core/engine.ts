// The public titles of the engines (title.en) follow the layout specification: Data, Terrain, Environment, People
// services movement, Scenarios. The engine contract. The city is described by three pillars, each answering one
// question: Geography describes what the city is (with a source), Code shows and tells it (map, interaction,
// interface, story), Planning proposes what is allowed, what should be and what if. Fifteen engines (5 + 5 + 5) carry
// them; each one has an id, a question, the paths it owns (for the boundary checks) and the commands that verify it.
// Not separate repositories: a module (modules/<id>) names its engine with the required `engine` field, and the
// façades in engines/<id>/index.ts re-export what an engine holds. Nothing here is imported by the app's entry.
import type { Lang } from './types';
import type { OdModule } from './module';

export type PillarId = 'geo' | 'code' | 'plan';
export type EngineId =
  | 'g1-data' | 'g2-analysis' | 'g3-terrain' | 'g4-environment' | 'g5-people'
  | 'c1-render' | 'c2-sim' | 'c3-ui' | 'c4-story' | 'c5-ask'
  | 'p1-fabric' | 'p2-rules' | 'p3-scenario' | 'p4-norms' | 'p5-participation';

export interface PillarInfo {
  id: PillarId;
  /** The pillar's name and the verb the public page uses. */
  title: Record<Lang, string>;
  verb: Record<Lang, string>;
  /** The question the pillar answers, the test of a module's place. */
  question: Record<Lang, string>;
  /** The check applied to everything in the pillar. */
  review: Record<Lang, string>;
  /** Whether the pillar is a public group of layers: Geography and Planning are; Code is how the layers are drawn, used
   *  and told, shown as an explanation without a layer list. */
  layers: boolean;
}

export interface EngineInfo {
  id: EngineId;
  pillar: PillarId;
  title: Record<Lang, string>;
  /** The umbrella question of the engine. */
  question: Record<Lang, string>;
  /** Repo-relative globs of the files it owns besides its modules (`*` within a name, `**` across folders). The most
   *  specific glob wins when two engines match one path; two equally specific ones are a test failure. */
  owns: string[];
  /** Repo-relative globs of the test files that verify it (every glob must match at least one file). */
  checks: string[];
  /** Nothing is built yet (Planning's rules and norms wait for data that is not verified): no files, no checks. */
  planned?: true;
}

export const PILLARS: PillarInfo[] = [
  { id: 'geo', title: { ro: 'Geografie', en: 'Geography' }, verb: { ro: 'Înțelege', en: 'Understand' }, question: { ro: 'Ce este orașul?', en: 'What is the city?' }, review: { ro: 'E corect și are sursă?', en: 'Is it correct, and does it have a source?' }, layers: true },
  { id: 'code', title: { ro: 'Cod', en: 'Code' }, verb: { ro: 'Vezi', en: 'See' }, question: { ro: 'Cum se vede, cum se folosește, cum se povestește?', en: 'How is it seen, used and told?' }, review: { ro: 'E accesibil, rapid, testat?', en: 'Is it accessible, fast and tested?' }, layers: false },
  { id: 'plan', title: { ro: 'Planning', en: 'Planning' }, verb: { ro: 'Modelează', en: 'Shape' }, question: { ro: 'Ce e permis, ce ar trebui, ce-ar fi dacă?', en: 'What is allowed, what should be, what if?' }, review: { ro: 'E util cuiva care decide?', en: 'Is it useful to someone who decides?' }, layers: true },
];

const T = (ro: string, en: string) => ({ ro, en });

export const ENGINES: EngineInfo[] = [
  { id: 'g1-data', pillar: 'geo', title: T('Date', 'Data'), question: T('De unde vin datele, sub ce licență, cât de proaspete?', 'Where does the data come from, on what licence, how fresh?'),
    owns: ['apps/viewer/src/core/any-city*.ts', 'apps/viewer/src/core/licence-gate*.ts', 'apps/viewer/src/core/provenance*.ts', 'apps/viewer/src/core/attribution*.ts', 'packages/data/src/manifest*.ts', 'apps/viewer/src/core/compare-sources*.ts', 'apps/viewer/src/core/osm-dates*.ts', 'apps/viewer/src/core/data-delay*.ts', 'apps/viewer/src/core/sources*.ts', 'pipeline/**', 'tools/catalog/**', 'schemas/source*.json', 'schemas/sources.json'],
    checks: ['apps/viewer/src/core/provenance*.test.ts', 'pipeline/tests/test_common.py'] },
  { id: 'g2-analysis', pillar: 'geo', title: T('Analiză', 'Analysis'), question: T('Ce iese din straturi puse laolaltă?', 'What comes out of layers put together?'),
    owns: ['apps/viewer/src/core/area-stats*.ts', 'apps/viewer/src/core/viewshed*.ts', 'apps/viewer/src/core/line-of-sight*.ts', 'apps/viewer/src/core/cost-surface*.ts', 'apps/viewer/src/core/along*.ts', 'apps/viewer/src/core/bins*.ts', 'apps/viewer/src/core/correlation*.ts', 'apps/viewer/src/core/per-capita*.ts', 'apps/viewer/src/core/reach-curve*.ts', 'apps/viewer/src/core/relief-analysis*.ts', 'apps/viewer/src/core/track-analysis*.ts', 'toolbox/**', 'server/**', 'apps/viewer/src/map/isovist*.ts', 'apps/viewer/src/map/viewshed-worker*.ts'],
    checks: ['apps/viewer/src/core/area-stats*.test.ts', 'apps/viewer/src/core/viewshed*.test.ts', 'apps/viewer/src/core/correlation*.test.ts', 'server/tests/*.py'] },
  { id: 'g3-terrain', pillar: 'geo', title: T('Teren', 'Terrain'), question: T('Cum arată pământul, apa, vegetația?', 'What are the ground, the water and the vegetation like?'),
    owns: ['pipeline/water_mask*.py', 'pipeline/landsat/**'],
    checks: ['pipeline/tests/test_bare_ground.py', 'apps/viewer/src/core/species-module.test.ts'] },
  { id: 'g4-environment', pillar: 'geo', title: T('Mediu', 'Environment'), question: T('Cum e aerul, căldura, zgomotul, lumina, vremea?', 'What are the air, heat, noise, light and weather like?'),
    owns: ['apps/viewer/src/core/sun*.ts', 'apps/viewer/src/core/heat*.ts', 'apps/viewer/src/core/cool-air*.ts', 'apps/viewer/src/core/wind-field*.ts', 'apps/viewer/src/core/precip*.ts', 'apps/viewer/src/core/snow-*.ts', 'apps/viewer/src/core/weather-card*.ts', 'apps/viewer/src/core/noaa*.ts', 'apps/viewer/src/core/night-glow*.ts'],
    checks: ['apps/viewer/src/core/sun*.test.ts', 'apps/viewer/src/core/snow-*.test.ts', 'apps/viewer/src/core/wind-field*.test.ts'] },
  { id: 'g5-people', pillar: 'geo', title: T('Oameni, servicii, mișcare', 'People, services, movement'), question: T('Cine locuiește, ce serviciu e aproape, cum se mișcă orașul?', 'Who lives here, which service is near, how does the city move?'),
    owns: ['apps/viewer/src/core/age-pyramid*.ts', 'apps/viewer/src/core/census-*.ts', 'apps/viewer/src/core/transit*.ts', 'apps/viewer/src/core/travel-modes*.ts', 'apps/viewer/src/core/traffic-engine*.ts'],
    checks: ['apps/viewer/src/core/age-pyramid*.test.ts', 'apps/viewer/src/core/census-*.test.ts', 'modules/smod/smod-module.test.ts', 'apps/viewer/src/core/servicii-module.test.ts'] },

  { id: 'c1-render', pillar: 'code', title: T('Hărți și randare', 'Maps and rendering'), question: T('Cum se desenează orașul, rapid și la fel de fiecare dată?', 'How is the city drawn, fast and the same every time?'),
    owns: ['apps/viewer/src/map/**', 'apps/viewer/src/three/**', 'apps/viewer/src/core/fx*.ts', 'apps/viewer/src/core/fx/**', 'apps/viewer/src/core/camera-*.ts', 'apps/viewer/src/core/realism*.ts', 'apps/viewer/src/core/quality*.ts', 'apps/viewer/src/core/perf*.ts', 'apps/viewer/src/core/lod-screen*.ts', 'apps/viewer/src/core/pixel-budget*.ts'],
    checks: ['apps/viewer/src/core/fx*.test.ts', 'apps/viewer/src/core/camera-*.test.ts', 'apps/viewer/src/map/*.test.ts'] },
  { id: 'c2-sim', pillar: 'code', title: T('Simulare și interacțiune', 'Simulation and interaction'), question: T('Cum merge timpul, cum conduci, mergi, zbori?', 'How does time run, how do you drive, walk, fly?'),
    owns: ['apps/viewer/src/core/anim-clock*.ts', 'apps/viewer/src/core/time*.ts', 'apps/viewer/src/core/drive*.ts', 'apps/viewer/src/core/ride*.ts', 'apps/viewer/src/core/walk*.ts', 'apps/viewer/src/core/follow*.ts', 'apps/viewer/src/core/gamepad*.ts', 'apps/viewer/src/core/held-keys*.ts', 'apps/viewer/src/core/flight-chase*.ts', 'apps/viewer/src/core/quiz*.ts', 'apps/viewer/src/core/race-*.ts', 'apps/viewer/src/three/xr-*.ts', 'apps/viewer/src/map/drive-controller*.ts'],
    checks: ['apps/viewer/src/core/time*.test.ts', 'apps/viewer/src/core/drive*.test.ts', 'apps/viewer/src/core/quiz*.test.ts'] },
  { id: 'c3-ui', pillar: 'code', title: T('Interfață și componente', 'Interface and components'), question: T('Poate oricine să o folosească, de la tastatură, cu cititor de ecran?', 'Can anyone use it, from the keyboard, with a screen reader?'),
    owns: ['apps/viewer/src/ui/**', 'themes/**', 'apps/viewer/src/core/theme-vars*.ts', 'apps/viewer/src/core/legend-*.ts', 'apps/viewer/src/core/full-list*.ts', 'apps/viewer/src/core/url-state*.ts', 'apps/viewer/src/core/saved-views*.ts', 'apps/viewer/src/core/embed*.ts'],
    checks: ['apps/viewer/src/ui/*.test.ts', 'apps/viewer/src/ui/*.test.tsx', 'apps/viewer/src/core/url-state*.test.ts', 'apps/viewer/src/core/legend-*.test.ts'] },
  { id: 'c4-story', pillar: 'code', title: T('Povești, animație, video', 'Stories, animation, video'), question: T('Cum se spune ce se vede, ca un clip care se repetă identic?', 'How is what is seen told, as a clip that repeats identically?'),
    owns: ['stories/**', 'apps/viewer/src/core/story-*.ts', 'apps/viewer/src/core/clip-*.ts', 'apps/viewer/src/core/video-timeline*', 'apps/viewer/src/core/subtitles*.ts', 'apps/viewer/src/core/sonify*.ts', 'apps/viewer/src/core/sound-*.ts', 'apps/viewer/src/map/exporter*.ts', 'apps/viewer/scripts/**'],
    checks: ['apps/viewer/src/core/story-*.test.ts', 'apps/viewer/src/core/clip-*.test.ts', 'apps/viewer/src/core/video-timeline*.test.ts'] },
  { id: 'c5-ask', pillar: 'code', title: T('Întrebări', 'Questions'), question: T('Cum devine o întrebare în limbaj natural un răspuns pe hartă?', 'How does a plain-language question become an answer on the map?'),
    owns: ['apps/viewer/src/core/ask*.ts', 'apps/viewer/src/core/search-ask*.ts', 'apps/viewer/src/ui/AskPanel*', 'server/parser*', 'server/ask*'],
    checks: ['apps/viewer/src/core/ask*.test.ts', 'apps/viewer/src/core/search-ask*.test.ts'] },

  { id: 'p1-fabric', pillar: 'plan', title: T('Țesut urban și indicatori', 'Urban fabric and indicators'), question: T('Cât e construit, cât de înalt, cât de dens?', 'How much is built, how tall, how dense?'),
    owns: ['apps/viewer/src/core/building-use*.ts', 'apps/viewer/src/core/dimensions*.ts', 'apps/viewer/src/core/volumes*.ts', 'apps/viewer/src/core/height-ruler*.ts', 'apps/viewer/src/core/section-plane*.ts', 'apps/viewer/src/core/interior*.ts'],
    checks: ['apps/viewer/src/core/building-use*.test.ts', 'apps/viewer/src/core/dimensions*.test.ts', 'apps/viewer/src/core/volumes*.test.ts'] },
  { id: 'p2-rules', pillar: 'plan', planned: true, title: T('Reglementări', 'Regulations'), question: T('Ce are voie să se construiască, după PUG și PUZ?', 'What may be built, by the master plan and the zoning plans?'),
    owns: [], checks: [] },
  { id: 'p3-scenario', pillar: 'plan', title: T('Scenarii', 'Scenarios'), question: T('Ce s-ar schimba dacă...?', 'What would change if...?'),
    owns: ['apps/viewer/src/core/plan-compare*.ts', 'apps/viewer/src/core/before-after*.ts', 'apps/viewer/src/ui/SplitCompare*'],
    checks: ['apps/viewer/src/core/plan-compare*.test.ts', 'apps/viewer/src/core/before-after*.test.ts'] },
  { id: 'p4-norms', pillar: 'plan', planned: true, title: T('Normare și echitate', 'Norms and equity'), question: T('Cât lipsește față de normă, pe cartier?', 'How far from the norm, by neighborhood?'),
    owns: [], checks: [] },
  { id: 'p5-participation', pillar: 'plan', title: T('Participare și monitorizare', 'Participation and monitoring'), question: T('Ce spun oamenii, ce se schimbă în timp?', 'What do people say, what changes over time?'),
    owns: ['apps/viewer/src/core/report*.ts', 'apps/viewer/src/core/kpi*.ts', 'apps/viewer/src/core/request-register*.ts', 'apps/viewer/src/core/share-note*.ts'],
    checks: ['apps/viewer/src/core/request-register*.test.ts', 'apps/viewer/src/core/cetateni-module.test.ts'] },
];

/** The registry with the files another repository adds to some engines (its own folders, as the paths it checks). */
export const withEngineFiles = (extra: Partial<Record<EngineId, { owns?: string[]; checks?: string[] }>>, engines: readonly EngineInfo[] = ENGINES): EngineInfo[] =>
  engines.map((e) => ({ ...e, owns: [...e.owns, ...(extra[e.id]?.owns ?? [])], checks: [...e.checks, ...(extra[e.id]?.checks ?? [])] }));

export const ENGINE_IDS: EngineId[] = ENGINES.map((e) => e.id);
export const engineById = (id: EngineId): EngineInfo | undefined => ENGINES.find((e) => e.id === id);
export const pillarOf = (id: EngineId): PillarId => engineById(id)?.pillar ?? 'code';
export const enginesOf = (pillar: PillarId): EngineInfo[] => ENGINES.filter((e) => e.pillar === pillar);

const rx = (glob: string) => new RegExp(`^${glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*')}$`);

/** The engine that owns a repo-relative path: the one whose matching glob is the most specific (the longest literal
 *  part); null when no engine claims it yet. */
export function ownerOf(path: string, engines: readonly EngineInfo[] = ENGINES): EngineId | null {
  let best: { id: EngineId; weight: number } | null = null;
  for (const e of engines) {
    for (const g of e.owns) {
      if (!rx(g).test(path)) continue;
      const weight = g.replace(/\*/g, '').length;
      if (!best || weight > best.weight) best = { id: e.id, weight };
    }
  }
  return best?.id ?? null;
}

/** True when `glob` matches the repo-relative `path` (the same matcher the tests use). */
export const globMatches = (glob: string, path: string): boolean => rx(glob).test(path);

export interface PillarGroup { pillar: PillarInfo; engines: { engine: EngineInfo; modules: Pick<OdModule, 'id' | 'title' | 'question'>[] }[] }

/** The catalog by pillar: the three questions, each with its engines and the modules (layers) each engine holds, in the
 *  registry's order and, inside an engine, alphabetically by title in the language. An engine with nothing yet is kept
 *  (a planned one says so): the structure is shown whole, not only where there is data. */
export function modulesByPillar(mods: readonly Pick<OdModule, 'id' | 'engine' | 'title' | 'question'>[], lang: Lang): PillarGroup[] {
  return PILLARS.map((pillar) => ({
    pillar,
    engines: enginesOf(pillar.id).map((engine) => ({ engine, modules: mods.filter((m) => m.engine === engine.id).sort((a, b) => a.title[lang].localeCompare(b.title[lang], lang)) })),
  }));
}
