// The kit's anti z-fighting rule for every
// extruded or overlaid layer of ours: it stands ELEVATE_EPS meters above the base map (its roads, vegetation, buildings and the
// terrain), and a flat shape is at least FLAT_EXTRA meters thick over that. Metres in the map's own units, so the same at every
// zoom and pitch (a fill-extrusion's height and base are world meters, not pixels).
export const ELEVATE_EPS = 1.5;
export const FLAT_EXTRA = 0.5;
/** The height (m) of a shape of `value` meters: over the raised base, never thinner than the flat minimum. */
export const raised = (value: number) => ELEVATE_EPS + Math.max(FLAT_EXTRA, value);

/** The hexagons of the observations: 6 m of height for every species seen (modules/_shared/species.ts), on the raised base. */
export const HEX_M_PER_SPECIES = 6;
/** The height in meters of a hexagon with `species` species, as the map's layer draws it (the layer's expression reads these constants; tested). */
export const hexHeightM = (species: number) => ELEVATE_EPS + Math.max(FLAT_EXTRA, HEX_M_PER_SPECIES * species);
/** Metres per CSS pixel on MapLibre's 512 px tiles at `zoom` and `lat`, and the screen height of a vertical meter-length at `pitch` (degrees): the legend's prisms
 *  are drawn with the same numbers the map is seen with (a vertical segment of h meters spans h / mpp * sin(pitch) px, perspective ignored). */
export const metresPerPx = (zoom: number, latDeg: number) => (78271.517 * Math.cos((latDeg * Math.PI) / 180)) / 2 ** zoom;
export const heightPx = (hMetres: number, zoom: number, latDeg: number, pitchDeg: number) => (hMetres / metresPerPx(zoom, latDeg)) * Math.sin((pitchDeg * Math.PI) / 180);

/** The day's map is 2D under its prisms: no module of a kit story asks for the 3D terrain (the modules with `terrain` are
 *  ortofoto, geologie, relief), so MapLibre draws none; the hills of the base map are its raster hillshade. A test keeps it so. */
export const FLAT_GROUND = true;

/** The UAT boundary of the kit, on every step of the day:
 *  a dotted line about 1.3 px at 1080p, dark gray at 70 % without a halo (it must show over the hillshade); on the steps where the UATs are the subject (the money, the synthesis) a second layer
 *  brings it to about 85 %. The names are small and light. The effective color keeps 1.5:1 or more against the page (tested). */
export const UAT_BORDER = { width: 1.3, color: '#6b7075', opacity: 0.7, subjectExtra: 0.5, label: { size: 12, color: '#7a8088', opacity: 0.9 } } as const;
