// The gate of the public build's modules (scripts/public-allow.mjs) on fixtures: a list with a private module FAILS,
// the same list without it PASSES, and each rule fails on its own case.
import { afterAll, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fxImports, gateProblems, loadAllow, LOC_MODULES, moduleRequires, requiredContent } from './public-allow.mjs';
import { exportNames, staticImport, stubCode, withoutContent } from './public-allow-plugin.ts';

const allow = loadAllow();
const MUST: string[] = (allow.decided.rows as { mustShip?: string[] }[]).flatMap((r) => r.mustShip ?? []);
const classOf = (m: string) => (/\/(studio|ops)\//.test(m) || m.includes('TunePanel') ? 'studio' : 'core');
const required = { stories: new Map([['01-copacii-cluj', new Set(['published'])]]), modules: new Map([['copaci', new Set(['x'])]]), themes: new Map([['civic', new Set(['x'])]]), fx: new Map() };
/** A list as the build writes it: many app modules (so the gate reads something), plus `extra`. */
const listOf = (...extra: string[]) => ({
  html: ['index.html', 'about.html'],
  modules: Object.fromEntries([...Array.from({ length: 60 }, (_, i) => `apps/viewer/src/core/m${i}.ts`), 'stories/01-copacii-cluj.json', 'modules/copaci/index.ts', 'themes/civic/theme.json', 'apps/viewer/src/core/fix-osm-flag.ts', ...MUST, ...extra].map((m) => [m, { chunks: ['index-x.js'] }])),
});
const gate = (list: ReturnType<typeof listOf>) => gateProblems(list, { allow, classOf, required, strip: new Map([['apps/viewer/src/ui/TunePanel.tsx', 'tune']]) });

describe('the public modules gate', () => {
  it('PASSES a list without private code', () => {
    expect(gate(listOf())).toEqual([]);
  });
  it('FAILS a story that is not published, a module or a theme no published story needs', () => {
    expect(gate(listOf('stories/99-nepublicat.json'))[0]).toMatch(/story not published/);
    expect(gate(listOf('modules/batimetrie/index.ts'))[0]).toMatch(/module not required/);
    expect(gate(listOf('themes/tron/theme.json'))[0]).toMatch(/theme not required/);
  });
  it('FAILS a file rules.json classes studio without a decided row, and a stripped module', () => {
    expect(gate(listOf('apps/viewer/src/ui/TunePanel.tsx')).join('\n')).toMatch(/stripped module still in the build[\s\S]*classed studio/);
  });
  it('FAILS a flag module not on the list, and a stripped flag whose module is in the build', () => {
    expect(gate(listOf('apps/viewer/src/core/brand-new-flag.ts'))[0]).toMatch(/flag not on the list/);
    expect(gate(listOf('apps/viewer/src/core/licence/brand-new-flag.ts'))[0]).toMatch(/flag not on the list/);
    expect(gate(listOf('apps/viewer/src/core/licence/outputs-flag.ts'))).toEqual([]);
    expect(gate(listOf('apps/viewer/src/ui/EpociPanel.tsx'))[0]).toMatch(/flag epoci is stripped/);
  });
  it("takes a published story's thumbnails as its own, and fails an unpublished one's", () => {
    expect(gate(listOf('stories/thumbs/01-copacii-cluj.webp', 'stories/thumbs/steps/01-copacii-cluj/1-start-16x9.webp'))).toEqual([]);
    expect(gate(listOf('stories/thumbs/steps/99-nepublicat/1-start-16x9.webp'))[0]).toMatch(/story not published/);
  });
  it('FAILS an html page seen as a module but not on the list, and a list with no page', () => {
    expect(gate(listOf('apps/viewer/tiles-bench.html')).join('\n')).toMatch(/html entry not on the list: tiles-bench\.html/);
    expect(gate({ ...listOf(), html: [] }).join('\n')).toMatch(/names no html page/);
  });
  it('FAILS when a feature listed as public is missing (Terrain profile)', () => {
    const l = listOf();
    delete l.modules['apps/viewer/src/ui/ProfileTool.tsx'];
    expect(gate(l).join('\n')).toMatch(/decided free but missing from the build: apps\/viewer\/src\/ui\/ProfileTool\.tsx/);
  });
  it('FAILS an html page not on the list (tiles-bench.html)', () => {
    expect(gate({ ...listOf(), html: ['index.html', 'tiles-bench.html'] })[0]).toMatch(/html entry not on the list: tiles-bench\.html/);
  });
  it('FAILS when it reads nothing (an empty list, an empty allow-list)', () => {
    expect(gateProblems({ modules: {}, html: [] }, { allow, classOf, required, strip: new Map() })[0]).toMatch(/holds 0 modules/);
    expect(gateProblems(listOf(), { allow, classOf, required: { ...required, stories: new Map() }, strip: new Map() }).join('\n')).toMatch(/no story/);
  });
});

describe('the allow-list generated from the published stories', () => {
  const root = mkdtempSync(join(tmpdir(), 'public-allow-'));
  afterAll(() => rmSync(root, { recursive: true, force: true }));
  const put = (f: string, v: unknown) => { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), typeof v === 'string' ? v : JSON.stringify(v)); };
  put('stories/01-a.json', { id: '01-a', place: 'p', theme: 'night', modules: ['flori'], steps: [{ fx: { bloom: { enabled: true } }, theme: 'zi' }] });
  put('stories/02-b.json', { id: '02-b', place: 'p', theme: 'tron', modules: ['batimetrie'], steps: [] });
  put('places/p/place.json', { id: 'p', defaultTheme: 'civic', modules: ['flori', 'vreme'] });
  for (const m of ['flori', 'miros', 'batimetrie', 'vreme']) put(`modules/${m}/index.ts`, m === 'flori' ? "import { x } from '../miros/factory';\nexport default x;\n" : 'export default {};\n');
  for (const [t, e] of [['civic', undefined], ['night', 'civic'], ['zi', undefined], ['tron', undefined], ['noapte', undefined]] as const) put(`themes/${t}/theme.json`, { id: t, ...(e ? { extends: e } : {}), fx: t === 'night' ? { stars: { enabled: true } } : {} });
  const r = requiredContent(root, { published: ['01-a'], places: ['p'], mainThemes: ['noapte'] });
  it('takes the published stories only, their modules with what those import, their themes with what those extend, and the main themes', () => {
    expect([...r.stories.keys()]).toEqual(['01-a']);
    expect([...r.modules.keys()].sort()).toEqual(['flori', 'miros']);
    expect([...r.themes.keys()].sort()).toEqual(['civic', 'night', 'noapte', 'zi']);
    expect(r.themes.get('civic')).toContain('default theme of p');
  });
  it('leaves out what only the place list or an unpublished story names (vreme, batimetrie, tron)', () => {
    expect(r.modules.has('vreme')).toBe(false);
    expect(r.modules.has('batimetrie')).toBe(false);
    expect(r.themes.has('tron')).toBe(false);
  });
  it('leaves out a module whose sources are all private in the public places, even when a published story names it', () => {
    const root2 = mkdtempSync(join(tmpdir(), 'public-allow-private-'));
    const put2 = (f: string, v: unknown) => { mkdirSync(dirname(join(root2, f)), { recursive: true }); writeFileSync(join(root2, f), typeof v === 'string' ? v : JSON.stringify(v)); };
    put2('stories/01-a.json', { id: '01-a', place: 'p', modules: ['oficial', 'mixt', 'liber'], steps: [] });
    put2('places/p/place.json', { id: 'p', modules: [], sources: { pa: { kind: 'pmtiles', private: true }, osm: { kind: 'pmtiles' } } });
    put2('modules/oficial/index.ts', "export default { requires: ['pa'], layers: () => [] };\n");
    put2('modules/mixt/index.ts', "export default { requires: ['pa', 'osm'] };\n");
    put2('modules/liber/index.ts', 'export default { requires: [] };\n');
    const r2 = requiredContent(root2, { published: ['01-a'], places: ['p'], mainThemes: [] });
    expect([...r2.modules.keys()].sort()).toEqual(['liber', 'mixt']);
    expect(r2.heldOut.get('oficial')).toBe('only private sources: p/pa');
    expect(moduleRequires("requires: ['noise-pa', \"x\"],")).toEqual(['noise-pa', 'x']);
    rmSync(root2, { recursive: true, force: true });
  });
  it('records a theme or module a published story asks for that is not public (a FAIL of the gate)', () => {
    put('stories/03-c.json', { id: '03-c', place: 'p', theme: 'macheta-x', modules: ['flori'], steps: [{ modules: ['privat'] }] });
    const r3 = requiredContent(root, { published: ['01-a', '03-c'], places: ['p'], mainThemes: [] });
    expect([...r3.missing.keys()].sort()).toEqual(['macheta-x', 'privat']);
    expect(gateProblems(listOf(), { allow, classOf, required: { ...required, missing: r3.missing }, strip: new Map() }).join('\n')).toMatch(/asks for a theme or module that is not public \(themes\/, modules\/\): macheta-x/);
  });
  it('takes the fx keys of the steps and of the themes', () => {
    expect([...r.fx.keys()].sort()).toEqual(['bloom', 'stars']);
  });
  it("The modules a point's own map opens with ship, though no story names them (land cover, acoperire)", () => {
    // the same list as core/loc-place.ts LOC_OPEN_MODULES (read as text: the app's sources are not this project's)
    const src = readFileSync(new URL('../src/core/loc-place.ts', import.meta.url), 'utf8');
    const open = /export const LOC_OPEN_MODULES[^=]*= \{([^}]*)\}/.exec(src)?.[1] ?? '';
    expect(LOC_MODULES).toEqual([...open.matchAll(/'([a-z0-9-]+)'\s*(?:,|$)/g)].map((m) => m[1]));
    expect(LOC_MODULES.length).toBeGreaterThan(0);
    put('modules/acoperire/index.ts', 'export default {};\n');
    const r4 = requiredContent(root, { published: ['01-a'], places: ['p'], mainThemes: [] });
    expect(r4.modules.get('acoperire')).toContain("the point's own map");
  });
});

describe('the build side', () => {
  it('takes the left-out modules and themes out of the content globs, the folder wildcard only', () => {
    const code = "import.meta.glob<OdModule>('../../../../modules/*/index.ts', { eager: true }); import.meta.glob<Partial<Theme>>('../../../../themes/*/presets/*.json')";
    expect(withoutContent(code, ['m1'], ['t1'])).toBe(`import.meta.glob<OdModule>(${JSON.stringify(['../../../../modules/*/index.ts', '!../../../../modules/m1/index.ts'])}, { eager: true }); import.meta.glob<Partial<Theme>>(${JSON.stringify(['../../../../themes/*/presets/*.json', '!../../../../themes/t1/presets/*.json'])})`);
  });
  it('stays fast on a long broken type argument', () => {
    const code = `import.meta.glob<<>${'<<>'.repeat(30)}`;
    const t0 = performance.now();
    expect(withoutContent(code, ['m1'], ['t1'])).toBe(code);
    expect(performance.now() - t0).toBeLessThan(500);
  });
  it('reads the effect modules wire-later.ts loads behind an fx key', () => {
    const src = ".then(() => (fxOf(theme).unire.enabled || m.getLayer('fx:unire-fill') ? import('../unire').then((x) => x.setUnire(m)) : undefined)).then(() => import('../pitches').then((x) => x.setPitches(m, theme)))";
    expect(fxImports(src, 'apps/viewer/src/map/three-layers/wire-later.ts')).toEqual([{ keys: ['unire'], spec: '../unire', file: 'apps/viewer/src/map/unire' }]);
  });
  it('stubs every value export with an inert function, types left out', () => {
    const names = exportNames("export const A = 1;\nexport function B() {}\nexport class C {}\nexport type T = 1;\nexport interface I {}\nexport { D, type E, F as G };\nexport default 3;\n");
    expect(names).toEqual(['A', 'B', 'C', 'D', 'G']);
    const code = stubCode(names, 'why');
    expect(code).toContain('export const B = function () { return null; };');
    expect(code).toContain('export default function () { return null; };');
  });
  it('tells a static import from a type import and a dynamic one', () => {
    expect(staticImport("import { TINT } from '../../map/unire';", '../../map/unire')).toBe(true);
    expect(staticImport("import type { X } from '../../map/unire';", '../../map/unire')).toBe(false);
    expect(staticImport("void import('../unire').then(f);", '../unire')).toBe(false);
  });
});
