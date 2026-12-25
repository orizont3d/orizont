// The world's shaded relief on the map's globe (map/world-relief.ts), the projection morph's own picture as Web
// Mercator tiles, so the relief goes on after the morph dissolves. `opacity` up to zoom `fadeFrom`, gone at `fadeTo`
// (the topographic sheet takes over on the way down). Off by default.
export const worldRelief = () => ({ enabled: false, src: 'data/world/relief-topo.pmtiles', opacity: 1, fadeFrom: 3, fadeTo: 5.6 });
