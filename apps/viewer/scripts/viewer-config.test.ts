import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve, sep } from 'node:path';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import type { Plugin } from 'vite';
import { contentPath, contentRootsPlugin, contentSwaps, withContentRoots } from './content-roots.ts';
import { withScripts } from './html-entries.ts';
import { isOutsideFile } from './public-content.ts';
import { PRIVATE_ID } from './private-slots-plugin.ts';
import { readCutConfig } from './public-story-cut.ts';
import { createViewerConfig } from './viewer-config.ts';
import { workspaceAlias } from './workspace-alias.ts';

const ROOT = resolve(import.meta.dirname, '../../..');
const app = realpathSync(mkdtempSync(join(tmpdir(), 'viewer-config-')));
const file = (path: string, text = '') => { const f = join(app, path); mkdirSync(join(f, '..'), { recursive: true }); writeFileSync(f, text); return f; };
const register = { full: file('src/register.ts'), core: file('src/register-core.ts') };
file('content/stories/a.json', '{}');
file('content/stories/decisions/list.json', '{}');
const roots = { stories: join(app, 'content/stories') };
const page = file('pages/bench.html', '<script type="module" src="./bench.ts"></script>');

afterAll(() => rmSync(app, { recursive: true, force: true }));
afterEach(() => vi.unstubAllEnvs());

const plugin = (c: ReturnType<typeof createViewerConfig>, name: string) => (c.plugins!.flat() as Plugin[]).find((p) => p?.name === name) as unknown as { resolveId(id: string): string | null } | undefined;

describe('createViewerConfig', () => {
  it('with nothing added registers nothing and has the two pages', () => {
    const c = createViewerConfig();
    expect(plugin(c, 'od-private-slots')!.resolveId(PRIVATE_ID)).toMatch(/^\0/);
    expect(plugin(c, 'od-html-entries')).toBeUndefined();
    expect(c.build!.rollupOptions!.input).toEqual({ index: 'index.html', about: 'about.html' });
  });

  it('takes a registration, packages, plugins and pages', () => {
    const c = createViewerConfig({ privateRegister: register, extraPackages: { '@app/x': join(app, 'src') }, extraPlugins: [{ name: 'own' }], htmlEntries: { bench: page } });
    expect(plugin(c, 'od-private-slots')!.resolveId(PRIVATE_ID)).toBe(register.full);
    expect((c.resolve!.alias as Record<string, string>)['@app/x']).toBe(join(app, 'src'));
    expect(plugin(c, 'own')).toBeDefined();
    expect(Object.keys(c.build!.rollupOptions!.input as object)).toEqual(['index', 'about', 'bench']);
    expect(c.server!.fs!.allow).toContain(join(app, 'src'));
  });

  it('a public build has no registration and no added page', () => {
    vi.stubEnv('VITE_PUBLIC', '1');
    const c = createViewerConfig({ privateRegister: register, htmlEntries: { bench: page } });
    expect(plugin(c, 'od-private-slots')!.resolveId(PRIVATE_ID)).toMatch(/^\0/);
    expect(plugin(c, 'od-html-entries')).toBeUndefined();
  });

  it('one kind of content replaced: the pages written after the build still read the places of this repository', () => {
    vi.stubEnv('VITE_PUBLIC', '1');
    const p = plugin(createViewerConfig({ contentRoots: roots }), 'day-addresses') as unknown as { configResolved(c: object): void; closeBundle(): void };
    p.configResolved({ build: { outDir: join(app, 'out') } });
    p.closeBundle();
    expect(existsSync(join(app, 'out/zi/index.html'))).toBe(true);
  });

  it('stops on a path that is not there and on a taken package name', () => {
    expect(() => createViewerConfig({ privateRegister: { ...register, core: join(app, 'no.ts') } })).toThrow(/privateRegister\.core is not there/);
    expect(() => createViewerConfig({ contentRoots: { stories: join(app, 'no') } })).toThrow(/contentRoots\.stories is not there/);
    expect(() => workspaceAlias({ '@orizont3d/core': app })).toThrow(/already/);
    expect(() => readCutConfig(join(app, 'no.json'))).toThrow();
    expect(readCutConfig(undefined)).toEqual({ storyEdits: {} });
  });
});

describe('content roots', () => {
  const src = join(ROOT, 'apps/viewer/src/core/content.ts');
  const swaps = contentSwaps(ROOT, roots);

  it('points the globs of a swapped folder at the named one, negative patterns too, and keeps their keys', () => {
    const out = withContentRoots("const a = import.meta.glob<X<Y>>(['../../../../stories/*.json', '!../../../../stories/b.json'], { eager: true });", src, swaps);
    const patterns = JSON.parse(/\((\["[^\]]*\])/.exec(out)![1]) as string[];
    expect(patterns.map((p) => resolve(join(src, '..'), p.replace('!', '')))).toEqual([join(roots.stories, '*.json'), join(roots.stories, 'b.json')]);
    expect(patterns[1]).toMatch(/^!/);
    const glob = () => ({ [patterns[0].replace(/\*/g, 'a')]: 1 });
    expect(new Function('glob', out.replace(/import\.meta\.glob<X<Y>>/, 'glob').replace('const a =', 'return'))(glob)).toEqual({ '../../../../stories/a.json': 1 });
  });

  it('escapes what a folder name could break the code with', () => {
    const odd = [{ from: swaps[0].from, to: join(ROOT, 'a<b\u2028') }];
    const from = `import.meta.glob('${relative(join(src, '..'), swaps[0].from).split(sep).join('/')}/*.json')`;
    const out = withContentRoots(from, src, odd);
    expect(out).toContain('a\\u003cb\\u2028');
    expect(out).not.toMatch(/[<\u2028]/);
  });

  it('leaves every other glob as it is', () => {
    const code = "import.meta.glob('../../../../places/*/place.json')";
    expect(withContentRoots(code, src, swaps)).toBe(code);
    expect(withContentRoots(code, src, [])).toBe(code);
  });

  it('an imported file is the named folder\'s when it has one', () => {
    const p = contentRootsPlugin(ROOT, roots);
    expect(p.resolveId('../../../../stories/decisions/list.json', src)).toBe(join(roots.stories, 'decisions/list.json'));
    expect(p.resolveId('../../../../stories/decisions/other.json', src)).toBeNull();
  });

  it('names a content file as the repository would, and knows a file from outside', () => {
    const dirs = { ...roots, places: join(ROOT, 'places') };
    expect(contentPath(dirs, join(roots.stories, 'a.json'))).toBe('stories/a.json');
    expect(isOutsideFile(ROOT, join(roots.stories, 'a.json'), dirs)).toBe(false);
    expect(isOutsideFile(ROOT, register.full, dirs)).toBe(true);
    expect(isOutsideFile(ROOT, src, dirs)).toBe(false);
  });
});

it('an added page reads its scripts from its own folder', () => {
  expect(withScripts('<script type="module" src="./a.ts"></script><script src="/b.js"></script>', '/x/y', (f) => `@${f}`)).toBe('<script type="module" src="@/x/y/a.ts"></script><script src="/b.js"></script>');
});
