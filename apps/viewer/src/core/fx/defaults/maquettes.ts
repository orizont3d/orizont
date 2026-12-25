// `fit`: every volume of a landmark's maquette kept inside its real outline's box times `fitMargin`
// (three/maquettes.ts fitRing); off = the volumes as the place's file has them.
export const maquettes = () => ({ enabled: false, facade: false, plaster: false, fit: false, fitMargin: 1.06 });
