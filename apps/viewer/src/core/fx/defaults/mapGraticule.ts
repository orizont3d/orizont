// The graticule on the map itself (map/graticule.ts), going on from the morph's down to the city. '' color = the
// theme's ink. Widths in px (the morph's 0.7 for 15 deg) for the coarsest level to the finest (5'); `opacity` the
// lines' own (3:1 at least against the paper, the ocean and the land).
export const mapGraticule = () => ({ enabled: false, color: '', opacity: 0.65, widths: [0.7, 0.6, 0.55, 0.5, 0.5] as number[], crosses: false });
