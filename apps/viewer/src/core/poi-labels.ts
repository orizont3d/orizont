// Placed by MapLibre's own collision (no two overlap; a card's shield keeps them from under the cards,
// map/clip-declutter.ts), the kinds first by rank. Pure: the look, the filter and the sort.
export const POI_LABELS = {
  enabled: false,
  /** The kinds labelled (OSM amenity / tourism / leisure values as the pipeline writes `kind`), in rank order. */
  kinds: ['place_of_worship', 'theatre', 'museum', 'monument', 'memorial', 'castle', 'townhall', 'arts_centre', 'square', 'park'] as string[],
  /** From this zoom (the close steps; nothing on the area's overview). */
  minZoom: 14.5,
  /** The text's size as a factor of the theme's labels. */
  size: 1.15,
};
export type PoiLabelsLook = typeof POI_LABELS;

/** A kind's rank, 0 first; -1 for a kind not labelled. */
export const poiRank = (kind: unknown, look: Pick<PoiLabelsLook, 'kinds'> = POI_LABELS): number => (typeof kind === 'string' ? look.kinds.indexOf(kind) : -1);

/** The layer's filter: a named point of one of the kinds (never one of the tileset's clusters). */
export const poiFilter = (look: Pick<PoiLabelsLook, 'kinds'> = POI_LABELS): unknown[] => ['all', ['!', ['has', 'point_count']], ['has', 'name'], ['!=', ['get', 'name'], ''], ['in', ['get', 'kind'], ['literal', look.kinds]]];

/** The symbol sort key: the rank (lower first), so a church is placed before a park when they would collide. */
export const poiSortKey = (look: Pick<PoiLabelsLook, 'kinds'> = POI_LABELS): unknown[] => ['match', ['get', 'kind'], ...look.kinds.flatMap((k, i) => [k, i]), look.kinds.length];
