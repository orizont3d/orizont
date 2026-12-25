// What a clip draws over its map, frame by frame, shared by the video export and the Play preview (the screen shows
// what the clip will): the cards, the step's label and chart, the step card (or the old burned subtitle), the timecode
// and the weather card, each a function of the clip's time. The export adds its own extras (the animatic's shot, a
// drive's chip and minimap) after these. Loaded with the export and with the preview, never by the entry. One file per
// function in ./clip-overlay/ (each with the private state just before it); this file only re-exports.

export * from './clip-overlay/step-at-time';
export * from './clip-overlay/clip-cards';
export * from './clip-overlay/legend-items';
export * from './clip-overlay/clip-recipe';
export * from './clip-overlay/hectare-run';
export * from './clip-overlay/clip-year';
export * from './clip-overlay/prepare-charts';
export * from './clip-overlay/record-cards';
export * from './clip-overlay/draw-clip-line';
export * from './clip-overlay/draw-clip-frame';
export * from './clip-overlay/draw-frame-source';
export * from './clip-overlay/big-text-of';
export * from './clip-overlay/prepare-clip-end';
export * from './clip-overlay/epoch-bar-at';
export * from './clip-overlay/brand';
