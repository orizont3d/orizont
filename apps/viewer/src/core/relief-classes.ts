// What the relief analysis needs in the entry: its look's defaults and the classes the legend shows. The maths
// stays in relief-analysis.ts, loaded with the tiles only when a mode is on.

/** The relief techniques drawn as raster tiles (map/relief-tiles.ts); the wireframe is a 3D layer. */
export const RASTER_MODES = ['slope', 'aspect', 'aspect-slope', 'contours', 'tri', 'tpi', 'curvature', 'tanaka', 'svf', 'hachures', 'swiss', 'geomorphons', 'rock', 'cs', 'hexes'] as const;

export interface ReliefLook {
  /** 'off' (the hillshade as before), a raster technique computed from the terrain tiles, or 'wireframe'. */
  /** 'light' = the baked relief with no light direction (core/relief-light.ts), where the place has it. */
  mode: 'off' | 'wireframe' | 'light' | (typeof RASTER_MODES)[number];
  opacity: number;
  /** Wireframe: grid spacing in metres and how far around the view's centre. */
  wireSpacing: number;
  wireRadius: number;
}
export const RELIEF: ReliefLook = { mode: 'off', opacity: 0.75, wireSpacing: 60, wireRadius: 4000 };

/** Slope classes (degrees) and their colours: flat green to steep red, as a slope map is read. */
export const SLOPE_CLASSES: [number, string][] = [[2, '#1a9850'], [5, '#91cf60'], [10, '#d9ef8b'], [15, '#fee08b'], [25, '#fc8d59'], [35, '#d73027'], [90, '#7f0000']];
/** Aspect: eight directions around a colour wheel (N, NE, E, ... NW), flat in grey. */
export const ASPECT_COLORS = ['#e31a1c', '#ff7f00', '#ffdd33', '#33a02c', '#1fb5b5', '#1f78b4', '#6a3d9a', '#e7298a'];
export const FLAT = '#bdbdbd';

/** The ten landforms of the geomorphons (Jasiewicz and Stepinski 2013), with their usual colours. */
export const GEOMORPHONS: { id: string; name: { ro: string; en: string }; color: string }[] = [
  { id: 'flat', name: { ro: 'plat', en: 'flat' }, color: '#dcdcdc' },
  { id: 'peak', name: { ro: 'vârf', en: 'peak' }, color: '#380000' },
  { id: 'ridge', name: { ro: 'creastă', en: 'ridge' }, color: '#c80000' },
  { id: 'shoulder', name: { ro: 'umăr', en: 'shoulder' }, color: '#ff5014' },
  { id: 'spur', name: { ro: 'pinten', en: 'spur' }, color: '#fad200' },
  { id: 'slope', name: { ro: 'versant', en: 'slope' }, color: '#fffadc' },
  { id: 'hollow', name: { ro: 'scobitură', en: 'hollow' }, color: '#b4e6c8' },
  { id: 'footslope', name: { ro: 'baza versantului', en: 'footslope' }, color: '#3caaf0' },
  { id: 'valley', name: { ro: 'vale', en: 'valley' }, color: '#0014ff' },
  { id: 'pit', name: { ro: 'groapă', en: 'pit' }, color: '#000038' },
];
