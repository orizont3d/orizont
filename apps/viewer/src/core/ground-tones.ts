// The ground in natural colours from the land cover the basemap already carries (OpenFreeMap's
// OpenMapTiles vector tiles, ODbL, (c) OpenStreetMap contributors: source-layers `landcover`, `landuse`, `park`), not a
// new dataset: grass, wood, fields, wetland and the built-up land each in a muted November tone, the unmapped ground
// (mostly fields round Cluj-Napoca) a dry grass-and-soil colour, the hillshade's shadows warm and its light pale. Only
// classes OSM maps; where nothing is mapped the ground is the background colour (said in the note). Off by default.

export interface GroundTonesLook {
  enabled: boolean;
  /** The unmapped ground (the background layer). */
  ground: string;
  /** OpenMapTiles `landcover` classes. */
  grass: string; wood: string; farmland: string; wetland: string; sand: string; rock: string;
  /** OpenMapTiles `landuse` classes, grouped. */
  built: string; industrial: string; green: string;
  /** Parks (`park` source-layer and the basemap's own park layers). */
  park: string;
  /** The hillshade's shadow, highlight and accent colours; '' keeps the theme's. */
  shadow: string; highlight: string; accent: string;
  opacity: number;
}

export const GROUND_TONES: GroundTonesLook = {
  enabled: false,
  ground: '#b9b48e',
  grass: '#a3ab7a', wood: '#6b7a4e', farmland: '#c2b88a', wetland: '#93a07c', sand: '#d6caa4', rock: '#b3ada0',
  built: '#d2cbbf', industrial: '#c7c2ba', green: '#97a877',
  park: '#8fa36c',
  shadow: '#4a4535', highlight: '#fbf6e8', accent: '#6e6650',
  opacity: 1,
};

export function groundTonesLook(theme?: { fx?: unknown }): GroundTonesLook {
  const over = (theme?.fx as Record<string, unknown> | undefined)?.groundTones;
  return over && typeof over === 'object' && !Array.isArray(over) ? { ...GROUND_TONES, ...(over as Partial<GroundTonesLook>) } : { ...GROUND_TONES };
}

/** The `landcover` fill's colour expression (class -> tone). */
export const landcoverColour = (g: GroundTonesLook) => ['match', ['get', 'class'], 'grass', g.grass, 'wood', g.wood, 'farmland', g.farmland, 'wetland', g.wetland, 'sand', g.sand, 'rock', g.rock, g.grass];
/** The `landuse` fill's colour expression. */
export const landuseColour = (g: GroundTonesLook) => ['match', ['get', 'class'],
  ['residential', 'suburb', 'neighbourhood', 'quarter', 'commercial', 'retail', 'school', 'college', 'university', 'hospital', 'kindergarten', 'library', 'theme_park', 'zoo'], g.built,
  ['industrial', 'garages', 'railway', 'military', 'dam', 'quarry'], g.industrial,
  ['cemetery', 'stadium', 'pitch', 'playground', 'track'], g.green,
  g.built];
export const LANDCOVER_CLASSES = ['grass', 'wood', 'farmland', 'wetland', 'sand', 'rock'];

/** The note (the panel / the clip's credit line). */
export const groundTonesNote = (lang: 'ro' | 'en') => (lang === 'ro'
  ? 'Culorile solului din acoperirea OpenStreetMap (OpenFreeMap / OpenMapTiles, ODbL); unde nu e cartat nimic, o culoare de câmp.'
  : 'Ground colours from OpenStreetMap land cover (OpenFreeMap / OpenMapTiles, ODbL); where nothing is mapped, a field colour.');
