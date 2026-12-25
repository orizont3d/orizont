// The ONE ornament, a basil leaf drawn as a single continuous line (the short bent stalk, the leaf's two edges, broad
// near the base and drawn to a point, then the curved midrib with four pairs of veins that arc toward the tip, each
// drawn out and back along itself) in a 24 x 24 box, no fill. The Story's cartouche draws it as SVG
// (ui/StoryCartouche.tsx), the clip's title card and cartouche as a Path2D of the same path
// (ui/clip-overlay/bistro.ts): one shape, two drawings. Not a bay leaf: a basil leaf is broad and ovate with a pointed
// tip.
export const BASIL_PATH = 'M3.6 22.5 Q5.2 20.6 6.3 18.5 C1.6 12.5 5.5 4.9 12.6 2.6 C16.1 1.5 19.2 1.8 22.3 1.6 C21.4 4.4 22.4 7.7 21.3 11.3 C19.1 18.5 12.1 22.2 6.3 18.5 L8.9 16.0 Q6.5 12.8 7.0 9.4 Q6.5 12.8 8.9 16.0 Q12.4 18.0 15.1 16.7 Q12.4 18.0 8.9 16.0 L11.9 13.1 Q9.6 9.9 10.3 6.5 Q9.6 9.9 11.9 13.1 Q15.2 15.0 18.1 13.5 Q15.2 15.0 11.9 13.1 L14.8 10.1 Q13.0 7.4 13.8 4.3 Q13.0 7.4 14.8 10.1 Q17.6 11.6 20.1 10.1 Q17.6 11.6 14.8 10.1 L17.6 7.0 Q16.5 5.1 17.3 2.7 Q16.5 5.1 17.6 7.0 Q19.6 7.9 21.6 6.6 Q19.6 7.9 17.6 7.0 L22.3 1.6';
/** The path's box, and the stroke's width in it (the Story's SVG and the clip's canvas draw the same). */
export const BASIL_BOX = 24, BASIL_STROKE = 1.25;
/** The ornament's size in the clip: 56 px at 1080p (48 to 64 px), scaled with the frame's short side. */
export const BASIL_CLIP_PX = 56;
