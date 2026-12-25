// The regional page stays private by default; the public build mounts it only with REGIONAL_PUBLIC = true.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { REGIONAL_PUBLIC, regionalMounts, regionalRoute } from './regional-flag';

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe('the regional flag', () => {
  it('is off for the public build by default', () => {
    expect(REGIONAL_PUBLIC).toBe(false);
  });

  it('public: the route does not mount unless the switch is on', () => {
    expect(regionalMounts(true, false)).toBe(false);
    expect(regionalMounts(true, true)).toBe(true);
    expect(regionalRoute('?regional=1', regionalMounts(true, false))).toBe(false);
    expect(regionalRoute('?regional=1', regionalMounts(true, true))).toBe(true);
  });

  it('private: the route mounts with ?regional=1, as before, and only with it', () => {
    expect(regionalMounts(false, false)).toBe(true);
    expect(regionalRoute('?regional=1&lvl=county', regionalMounts(false))).toBe(true);
    for (const s of ['', '?regional=0', '?f=regional', '?f=profil&profil=cluj-napoca']) expect(regionalRoute(s, regionalMounts(false)), s).toBe(false);
  });

  it('the build constant follows VITE_PUBLIC: off in public, on in private', async () => {
    vi.stubEnv('VITE_PUBLIC', '1');
    vi.resetModules();
    const pub = await import('./regional-flag');
    expect(pub.REGIONAL_ON).toBe(false);
    expect(pub.regionalRoute('?regional=1')).toBe(false);
    expect(pub.RegionalAnalysis).toBeNull();
    vi.unstubAllEnvs();
    vi.stubEnv('VITE_PUBLIC', '');
    vi.resetModules();
    const priv = await import('./regional-flag');
    expect(priv.REGIONAL_ON).toBe(true);
    expect(priv.regionalRoute('?regional=1')).toBe(true);
    expect(priv.RegionalAnalysis).not.toBeNull();
  });

  it('main.tsx opens the page only through the flag, and builds its chunk only when it mounts', () => {
    const main = readFileSync(new URL('../main.tsx', import.meta.url), 'utf8');
    expect(main).not.toMatch(/isRegionalRoute\(/);
    expect(main).toMatch(/const regional = regionalRoute\(window\.location\.search\)/);
    expect(main).not.toMatch(/import\(['"]\.\/ui\/RegionalView/);
    expect(main).toMatch(/import \{ RegionalAnalysis, regionalRoute \} from '\.\/core\/regional-flag'/);
  });
});
