// The four categories of the agreement of the two noise maps (modules/zgomot-acord): quiet on both, on the official
// map only, on our estimate only, on neither. Okabe-Ito, told apart without colour (solid / dashed / dotted). Shared by
// the module's layers and the clip's sound legend (ui/sound-legend-draw.ts).
export const AGREE = [
  { id: 'both_quiet', color: '#009E73', dash: null, label: { en: 'Quiet on both maps', ro: 'Liniștit pe ambele hărți' } },
  { id: 'official_only', color: '#56B4E9', dash: [3, 2], label: { en: 'Quiet on the official map only', ro: 'Liniștit doar pe harta oficială' } },
  { id: 'ours_only', color: '#E69F00', dash: [0.1, 2.2], label: { en: 'Quiet on our estimate only', ro: 'Liniștit doar în estimarea noastră' } },
  { id: 'neither', color: '#707070', dash: null, label: { en: 'Quiet on neither', ro: 'Liniștit pe niciuna' } },
] as const;
