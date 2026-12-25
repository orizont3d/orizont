// With VITE_BASEMAP_BASE the global registry's base map entries point at our planet file (build time).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { mirrorPlanet, mirrorRegistry, OFM_PLANET } from './basemap-mirror-plugin.ts';

const BASE = 'https://tiles.example.invalid/planet/basemap/mirror/v1/';
const PLANET = 'https://tiles.example.invalid/planet/basemap/openfreemap/20261018/planet.pmtiles';

describe('the registry through the base map mirror', () => {
  it('the planet sits on the mirror host; VITE_BASEMAP_PLANET overrides it; nothing without a base', () => {
    expect(mirrorPlanet({ VITE_BASEMAP_BASE: BASE })).toBe(PLANET);
    expect(mirrorPlanet({ VITE_BASEMAP_BASE: BASE, VITE_BASEMAP_PLANET: 'https://x.org/p.pmtiles' })).toBe('https://x.org/p.pmtiles');
    expect(mirrorPlanet({ VITE_BASEMAP_BASE: ' ' })).toBeUndefined();
    expect(mirrorPlanet({})).toBeUndefined();
  });
  it('rewrites every base map entry of the real registry, and only with a mirror', () => {
    const text = readFileSync(join(__dirname, '../src/core/layer-cascade/global-registry.json'), 'utf8');
    const n = text.split(OFM_PLANET).length - 1;
    expect(n).toBeGreaterThan(0);
    const out = mirrorRegistry(text, PLANET);
    expect(out).not.toContain('tiles.openfreemap.org/planet');
    expect(out.split(PLANET).length - 1).toBe(n);
    expect(JSON.parse(out).planetBase).toBe(JSON.parse(text).planetBase);
    expect(mirrorRegistry(text, undefined)).toBe(text);
  });
});
