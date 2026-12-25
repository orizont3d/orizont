// The saturation of an aerial or satellite photo by zoom, shared by the imagery modules (ortofoto, satelit).

/** The photo's saturation by zoom, drained far out and back to its color close in (a constant when the range is empty). */
export function photoSaturation(im: { saturation: number; farSaturation: number; farZoom: number; nearZoom: number }): number | unknown[] {
  return im.nearZoom > im.farZoom && im.farSaturation !== im.saturation ? ['interpolate', ['linear'], ['zoom'], im.farZoom, im.farSaturation, im.nearZoom, im.saturation] : im.saturation;
}
