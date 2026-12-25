// The global registry's base map entries (buildings, streets, POIs, `via: basemap`) name OpenFreeMap's TileJSON as
// their url. With VITE_BASEMAP_BASE they name our planet file instead, rewritten here at build time, so no
// OpenFreeMap tile address is left in a mirrored build (check:public holds it). The planet sits on the mirror's host
// (tools/basemap-mirror/README.md); VITE_BASEMAP_PLANET overrides it (a new planet build). Without the variable
// nothing changes. The themes' styles are switched at run time by src/core/basemap-mirror.ts.
import type { Plugin } from 'vite';

export const OFM_PLANET = 'https://tiles.openfreemap.org/planet';
export const MIRROR_PLANET_PATH = 'planet/basemap/openfreemap/20261018/planet.pmtiles';

/** Our planet PMTiles url for a mirrored build (undefined: no mirror). */
export function mirrorPlanet(env: Record<string, string | undefined>): string | undefined {
  const base = env.VITE_BASEMAP_BASE?.trim();
  if (!base) return undefined;
  const own = env.VITE_BASEMAP_PLANET?.trim();
  return own || new URL(`/${MIRROR_PLANET_PATH}`, base).toString();
}

/** The registry's text with OpenFreeMap's planet swapped for ours (unchanged without a mirror). */
export function mirrorRegistry(code: string, planet: string | undefined): string {
  return planet ? code.split(OFM_PLANET).join(planet) : code;
}

export function basemapMirrorRegistry(): Plugin {
  let planet: string | undefined;
  return {
    name: 'basemap-mirror-registry',
    configResolved(c) { planet = mirrorPlanet(c.env as Record<string, string | undefined>); },
    transform(code, id) {
      if (!planet || !/layer-cascade\/global-registry\.json(\?.*)?$/.test(id)) return null;
      return { code: mirrorRegistry(code, planet), map: null };
    },
  };
}
