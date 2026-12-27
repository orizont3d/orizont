// The relief in 3D wherever the place has elevation tiles. With the 3D map on, a place whose active layers ask for no
// terrain (the land cover of a picked point, the trees of a city) still stands on its ground. A module that draws the
// ground keeps its own exaggeration; the flat 2D map, the start globe and a map driven by a story or its clip get no
// default (a story's steps name their own relief). Pure: the map's side is map/style-layers.ts terrainWanted, which
// adds the terrain's own source (terrainSourceOf, apart from the hillshade's) with its credit for the map's footer.
import { sourceShown } from '@orizont3d/data/data';
import type { OdModule } from './module';
import type { Place } from './types';

/** The default relief's exaggeration, before the theme's fx.terrain.exaggeration scales it: the true heights. A module
 *  about the ground lifts its own (the relief 1.3, the satellite view 1.5) for its own reading; under any other layer the
 *  map shows the ground as it is, so a plain stays a plain and a hill keeps its real slope, with nothing overstated. */
export const DEFAULT_TERRAIN_EXAGGERATION = 1;

/** Whether the place has elevation tiles to stand the 3D map on: a raster-dem `terrain` source the build shows (the
 *  place's own, or the planet registry's for a picked point, core/loc-place.ts). */
export const hasElevation = (place: Pick<Place, 'sources'>): boolean => {
  const src = place.sources.terrain;
  return !!src && src.kind === 'raster-dem' && sourceShown(src);
};

/** When the map draws the default relief: the explored map in 3D. Not the flat 2D map, not the start globe, and not
 *  while a story or a clip's export drives the map. */
export function reliefByDefaultOn(s: { lite: boolean; home: boolean; story: boolean; exporting: boolean }): boolean {
  return !s.lite && !s.home && !s.story && !s.exporting;
}

/** The terrain's exaggeration before the theme's factor: the first active module's own when its terrain source is on
 *  the map (`moduleSource`), else the default where the place has elevation tiles and the map takes it (`byDefault`),
 *  else null (flat). */
export function terrainBase(place: Pick<Place, 'sources'>, modules: readonly Pick<OdModule, 'terrain'>[], o: { moduleSource: boolean; byDefault: boolean }): number | null {
  const own = o.moduleSource ? modules.find((mod) => mod.terrain)?.terrain : undefined;
  if (own) return own;
  return o.byDefault && hasElevation(place) ? DEFAULT_TERRAIN_EXAGGERATION : null;
}
