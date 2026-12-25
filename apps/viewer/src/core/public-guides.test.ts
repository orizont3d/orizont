// The guides of docs/ (a place, a module, a story), ARCHITECTURE.md and the example page of examples/: the JSON and the
// code they print are the ones checked here (schemas, the content of the repository, the module contract), and the
// commands they give are scripts of the packages. The guides cannot drift from the code.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import Ajv2020 from 'ajv/dist/2020';
import { afterAll, describe, expect, it } from 'vitest';
import type { Feature, OdModule } from './module';
import { availableModules } from './module';
import { checkModule, type ModuleContract } from './module-checks';
import type { Place, Theme } from './types';
import relief from '../../../../modules/relief/index.ts';
import { moduleOnMap } from '../../../../examples/module-on-a-map/module-on-map.ts';

const root = new URL('../../../../', import.meta.url);
const ROOT = fileURLToPath(root);
const read = (f: string) => readFileSync(new URL(f, root), 'utf8');
const json = <T = Record<string, unknown>>(f: string) => JSON.parse(read(f)) as T;
const GUIDES = ['docs/ADD-A-PLACE.md', 'docs/ADD-A-MODULE.md', 'docs/WRITING-A-STORY.md', 'ARCHITECTURE.md'];
const EXAMPLE = 'examples/module-on-a-map';

const ajv = () => new Ajv2020({ allErrors: true, strict: false });
const validator = (schema: string) => ajv().compile(json(`schemas/${schema}`));
const validPlace = validator('place.schema.json');
const validStory = validator('story.schema.json');
const validManifest = validator('manifest.schema.json');

/** The code block a guide prints right after "Save this as `<file>`" (or "Save it as"). */
function savedAs(md: string, file: string): string {
  const at = md.search(new RegExp(`Save (?:this|it) as\\s+\`${file.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}\``));
  expect(at, `the guide saves ${file}`).toBeGreaterThanOrEqual(0);
  return /```\w*\n([\s\S]*?)\n```/.exec(md.slice(at))![1];
}
const jsonBlocks = (md: string) => [...md.matchAll(/```json\n([\s\S]*?)\n```/g)].map((m) => JSON.parse(m[1]) as Record<string, unknown>);
const civic = json<Theme>('themes/civic/theme.json');
const inBox = (place: Place, cam: number[]) => cam[0] >= place.bbox[0] && cam[0] <= place.bbox[2] && cam[1] >= place.bbox[1] && cam[1] <= place.bbox[3];
const loadModule = async (id: string) => (await import(/* @vite-ignore */ pathToFileURL(join(ROOT, `modules/${id}/index.ts`)).href)).default as OdModule;

describe('every place and story of the repository', () => {
  it('is valid against its schema (the guides and the README say they are checked)', async () => {
    const { readdirSync } = await import('node:fs');
    for (const id of readdirSync(new URL('places/', root))) {
      if (!existsSync(new URL(`places/${id}/place.json`, root))) continue;
      expect(validPlace(json(`places/${id}/place.json`)), `${id}: ${JSON.stringify(validPlace.errors)}`).toBe(true);
    }
    for (const f of readdirSync(new URL('stories/', root)).filter((x) => x.endsWith('.json'))) {
      expect(validStory(json(`stories/${f}`)), `${f}: ${JSON.stringify(validStory.errors)}`).toBe(true);
    }
  });
});

describe('docs/ADD-A-PLACE.md', () => {
  const md = read('docs/ADD-A-PLACE.md');
  const [place, more, manifest] = jsonBlocks(md) as [Place & Record<string, unknown>, Pick<Place, 'sources' | 'credits'>, Record<string, unknown>];

  it('prints, in order, the place, the source to add and a manifest, and saves the place where its id says', () => {
    expect(place.id).toBe('cluj-napoca');
    expect(savedAs(md, `places/${place.id}/place.json`)).toContain(`"id": "${place.id}"`);
    expect(Object.keys(more)).toEqual(['sources', 'credits']);
    expect(md).toContain(`?place=${place.id}`);
  });
  it('the place is valid, its theme and modules ship, and its camera is inside it', async () => {
    expect(validPlace(place), JSON.stringify(validPlace.errors)).toBe(true);
    expect(existsSync(new URL(`themes/${place.defaultTheme}/theme.json`, root))).toBe(true);
    expect(inBox(place, place.center)).toBe(true);
    const mods = Object.fromEntries(await Promise.all(place.modules.map(async (id) => [id, await loadModule(id)] as const)));
    expect(availableModules(mods, place, 'public', []).map((m) => m.id)).toEqual(place.modules);
  });
  it('the place with the added source and credit is still valid; the manifest is valid and names that source', () => {
    const merged = { ...place, sources: { ...place.sources, ...more.sources }, credits: { ...place.credits, ...more.credits } };
    expect(validPlace(merged), JSON.stringify(validPlace.errors)).toBe(true);
    for (const s of Object.values(more.sources)) expect(merged.credits[s.credit!], s.credit).toBeTruthy();
    expect(validManifest(manifest), JSON.stringify(validManifest.errors)).toBe(true);
    expect(Object.keys(manifest)).toEqual(Object.keys(more.sources));
  });
});

describe('docs/ADD-A-MODULE.md', () => {
  const md = read('docs/ADD-A-MODULE.md');
  const [place, more, manifest] = jsonBlocks(read('docs/ADD-A-PLACE.md')) as [Place, Pick<Place, 'sources' | 'credits'>, Record<string, never>];
  const tmp = mkdtempSync(join(tmpdir(), 'guide-module-'));
  afterAll(() => rmSync(tmp, { recursive: true, force: true }));
  // The guide's two files, written as they are printed, their imports pointed at this repository.
  const write = (file: string) => {
    const code = savedAs(md, `modules/drinking-water/${file}`).replaceAll("'../../apps/viewer/", `'${pathToFileURL(join(ROOT, 'apps/viewer/')).href}`);
    mkdirSync(join(tmp, 'drinking-water'), { recursive: true });
    writeFileSync(join(tmp, 'drinking-water', file), code);
    return pathToFileURL(join(tmp, 'drinking-water', file)).href;
  };

  it('the module and its contract agree, and the place of the place guide offers the module', async () => {
    const mod = (await import(/* @vite-ignore */ write('index.ts'))).default as OdModule;
    const checks = (await import(/* @vite-ignore */ write('checks.ts'))).default as ModuleContract;
    const withWater: Place = { ...place, modules: [...place.modules, mod.id], sources: { ...place.sources, ...more.sources }, credits: { ...place.credits, ...more.credits } };
    expect(availableModules({ relief, [mod.id]: mod }, withWater, 'public', []).map((m) => m.id)).toContain(mod.id);
    const fails = checkModule(checks, { place: withWater, manifest, mod, theme: civic, fx: {} }).filter((f) => f.status === 'FAIL');
    expect(fails).toEqual([]);
    expect(mod.layers(civic).map((l) => l.id)).toEqual(checks.outputs.layers);
    expect(mod.legend(civic).length).toBeGreaterThanOrEqual(checks.outputs.legend);
    expect(mod.credits(withWater).every((k) => withWater.credits[k])).toBe(true);
    expect(md).toContain(`?place=${place.id}&m=${mod.id}`);
  });
  it('rows: the same tap from two tiles is one row; the list, the numbers and the sentence say the same', async () => {
    const mod = (await import(/* @vite-ignore */ write('index.ts'))).default as OdModule;
    const tap = (name: string | null) => ({ layer: { id: 'od:drinking-water' }, geometry: { type: 'Point', coordinates: [23.5899, 46.7712] }, properties: { name } }) as unknown as Feature;
    const other = { layer: { id: 'od:other' }, geometry: { type: 'Point', coordinates: [23.6, 46.77] }, properties: {} } as unknown as Feature;
    const rows = mod.rows([tap('Piata Unirii'), tap('Piata Unirii'), other]);
    expect(rows).toHaveLength(1);
    expect(mod.listView(rows, 'en').rows).toHaveLength(1);
    const stats = mod.stats(rows);
    expect(stats[0].value).toBe(1);
    expect(mod.story(stats, place, 'en')).toBe('Cluj-Napoca: 1 mapped drinking water taps in view.');
  });
});

describe('docs/WRITING-A-STORY.md', () => {
  const md = read('docs/WRITING-A-STORY.md');
  const story = JSON.parse(savedAs(md, 'stories/lab-somes-cluj.json')) as { id: string; day: number; place: string; theme: string; modules: string[]; steps: { cam: number[]; modules?: string[]; text: { en: string; ro: string } }[] };

  it('is valid, its id is its file name, and the guide opens it by that id', () => {
    expect(validStory(story), JSON.stringify(validStory.errors)).toBe(true);
    expect(story.id).toBe('lab-somes-cluj');
    expect(story.day).toBe(0);
    expect(md).toContain(`story=${story.id}`);
  });
  it('plays on a place, a theme and modules that ship, with every camera inside the place', async () => {
    const place = json<Place>(`places/${story.place}/place.json`);
    expect(existsSync(new URL(`themes/${story.theme}/theme.json`, root))).toBe(true);
    const ids = [...new Set([...story.modules, ...story.steps.flatMap((s) => s.modules ?? [])])];
    for (const id of ids) {
      const mod = await loadModule(id);
      expect(mod.appliesTo, id).toContain(place.type);
      for (const s of mod.requires) expect(place.sources[s], `${id} needs ${s}`).toBeTruthy();
      // no layer file to download: every source the story's modules read is a full address
      for (const s of mod.requires) expect(place.sources[s].url, `${id}: ${s}`).toMatch(/^https:\/\//);
    }
    for (const step of story.steps) {
      expect(inBox(place, step.cam), `camera ${step.cam}`).toBe(true);
      expect(step.text.en && step.text.ro).toBeTruthy();
    }
  });
});

describe('examples/module-on-a-map', () => {
  const place = json<Place>('places/cluj-napoca/place.json');

  it('gives MapLibre the place source as <place>/<source> and the module layers as od:<layer>, on that source', () => {
    const drawn = moduleOnMap(place, relief, civic, 'en');
    expect(Object.keys(drawn.sources)).toEqual(['cluj-napoca/terrain']);
    expect(drawn.sources['cluj-napoca/terrain']).toMatchObject({ type: 'raster-dem', encoding: 'terrarium' });
    for (const l of drawn.layers) {
      expect(l.id.startsWith('od:')).toBe(true);
      if ('source' in l) expect(drawn.sources[l.source as string], l.id).toBeTruthy();
    }
    expect(drawn.legend.length).toBeGreaterThan(0);
    expect(drawn.credits).toEqual([place.credits.terrain.text]);
  });
  it('refuses a place that lacks a required source, and a source kind it does not handle', () => {
    expect(() => moduleOnMap({ ...place, sources: {} }, relief, civic)).toThrow(/requires/);
    expect(() => moduleOnMap({ ...place, sources: { terrain: { kind: 'pmtiles', url: 'data/x.pmtiles', credit: 'terrain' } } } as Place, relief, civic)).toThrow(/handles/);
  });
  it('uses the viewer versions of maplibre-gl and vite, so the example runs on what the viewer is tested with', () => {
    const own = json<{ dependencies: Record<string, string>; devDependencies: Record<string, string>; scripts: Record<string, string> }>(`${EXAMPLE}/package.json`);
    const app = json<{ dependencies: Record<string, string>; devDependencies: Record<string, string> }>('apps/viewer/package.json');
    expect(own.dependencies['maplibre-gl']).toBe(app.dependencies['maplibre-gl']);
    expect(own.devDependencies.vite).toBe(app.devDependencies.vite);
    for (const [, name] of read(`${EXAMPLE}/README.md`).matchAll(/npm run ([\w:-]+)/g)) expect(own.scripts[name], name).toBeTruthy();
  });
});

describe('the commands of the guides', () => {
  it('are scripts of the app package, run from apps/viewer', () => {
    const scripts = json<{ scripts: Record<string, string> }>('apps/viewer/package.json').scripts;
    for (const g of GUIDES) for (const [, name] of read(g).matchAll(/npm run ([\w:-]+)/g)) expect(scripts[name], `${g}: npm run ${name}`).toBeTruthy();
  });
});
