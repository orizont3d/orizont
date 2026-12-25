// Only what a module draws from a file becomes a source (the base map's own layers and the missing ones do not); each
// carries its step, both resolutions and the exact citation. Its own module (M4): ./global-sources.ts is in the first
// screen, this is read only by the lazy path.
import type { Place, SourceCascade } from '../types';
import { planetCreditKey } from './global-sources';
import { PLANET_KINDS, type PlanetResolution } from './planet';

export { planetCreditKey };

export function planetSources(all: PlanetResolution[]): { sources: Place['sources']; credits: Place['credits'] } {
  const sources: Place['sources'] = {};
  const credits: Place['credits'] = {};
  for (const r of all) {
    if (r.source !== 'planet') continue;
    credits[planetCreditKey(r)] = { text: r.citation, license: r.license, tier: r.tier, name: r.name, ...(r.sourceUrl ? { url: r.sourceUrl } : {}) };
    const kind = PLANET_KINDS[r.kind].placeKind;
    if (!kind) continue;
    const cascade: SourceCascade = { treapta: r.treapta, name: r.name, license: r.license, tier: r.tier, citation: r.citation, layer: r.layer, reduced: r.reduced, sourceM: r.resolution.sourceM, shownM: r.resolution.shownM };
    sources[r.layer] = { kind, url: r.url, credit: planetCreditKey(r), maxzoom: r.maxzoom, ...(r.tileSize ? { tileSize: r.tileSize } : {}), cascade };
  }
  return { sources, credits };
}
