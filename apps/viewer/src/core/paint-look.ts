// The painterly look: a Kuwahara filter over the map under its labels, so streets, roofs and fields turn into flat
// strokes of colour like an oil sketch while the names stay sharp. Off by default; the automatic quality leaves it out
// from level 2.
export interface PaintLook { enabled: boolean; /** Brush size in CSS pixels (the filter's radius). */ radius: number; /** 0 = the map, 1 = all paint. */ mix: number }
export const PAINT: PaintLook = { enabled: false, radius: 5, mix: 1 };

/** The radius in device pixels, kept small enough for the GPU (the filter reads (r + 1)^2 x 4 texels). */
export const paintRadiusPx = (look: PaintLook, dpr: number) => Math.max(1, Math.min(10, Math.round(look.radius * dpr)));
