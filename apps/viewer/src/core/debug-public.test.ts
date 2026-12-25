import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const SRC = resolve(__dirname, '..');
/** Pages and tools that are not the public app. */
const NOT_PUBLIC = /^(lab|studio|userdata)\//;

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { if (name !== 'vendor') sources(p, out); continue; }
    if (/\.(ts|tsx)$/.test(name) && !/\.(test|spec)\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}
const files = sources(SRC).map((f) => ({ f: relative(SRC, f), s: readFileSync(f, 'utf8') })).filter(({ f }) => !NOT_PUBLIC.test(f));
const hits = (re: RegExp, skip: string[] = []) => files.filter(({ f, s }) => !skip.includes(f) && re.test(s)).map(({ f }) => f);

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe('no debug helper in the public app', () => {
  it('the debug sphere is gone (file and any `debug=sphere` switch)', () => {
    expect(existsSync(join(SRC, 'map/debug-sphere.ts'))).toBe(false);
    expect(hits(/debug-sphere|addDebugSphere|debugSphereOn|['"]sphere['"]\s*\)?\s*;?\s*\/\/\s*debug/)).toEqual([]);
  });
  it('no three.js *Helper objects (axes, grid, camera, light, box helpers) outside the lab pages', () => {
    // xr-hall.ts: the 360 hall's floor grid (1 m cells) is part of the scene the visitor sees, not a debug aid
    expect(hits(/new\s+(?:THREE\.)?(?:Axes|Grid|PolarGrid|Camera|Box|Box3|Arrow|Plane|Skeleton|DirectionalLight|PointLight|SpotLight|HemisphereLight|RectAreaLight)Helper\s*\(/, ['three/xr-hall.ts'])).toEqual([]);
  });
  it('no GUI / stats panels (lil-gui, dat.gui, stats.js) outside the lab pages', () => {
    expect(hits(/from\s+['"](?:lil-gui|dat\.gui|stats\.js|stats-gl|three\/examples\/jsm\/libs\/(?:lil-gui|stats))/)).toEqual([]);
  });
  it('every debug switch of the link is read through core/debug-flags.ts', () => {
    expect(hits(/\.get\(\s*['"](?:debug|fxdebug|space|tearDebug)['"]\s*\)|\[\?&\](?:tearDebug|fxdebug|debug|space)=/, ['core/debug-flags.ts'])).toEqual([]);
  });
});

describe('the debug switches', () => {
  it('read from the link in a dev or private build', async () => {
    vi.stubEnv('VITE_PUBLIC', '');
    const { debugParam } = await import('./debug-flags');
    expect(debugParam('fxdebug', '?fxdebug=1')).toBe('1');
    expect(debugParam('space', '?space=halo')).toBe('halo');
  });
  it('always off in the public build (VITE_PUBLIC=1)', async () => {
    vi.stubEnv('VITE_PUBLIC', '1');
    const { debugParam } = await import('./debug-flags');
    expect(debugParam('fxdebug', '?fxdebug=1')).toBeNull();
    expect(debugParam('space', '?space=halo')).toBeNull();
    expect(debugParam('tearDebug', '?tearDebug=1')).toBeNull();
  });
});
