// The radius of a petition's circle on the map, in CSS pixels, as a function of its signatures: linear in the
// SQUARE ROOT of the signatures (so the circle's AREA is proportional), between these stops. The map layer (modules/cetateni)
// and the size legend of the clip both read this one
// table, so the legend's circle for a value is the map's circle for that value (tested).
// An offset added to the radius breaks the area proportion; the radius is now k * sqrt(value) with a 3 px FLOOR only
// (a threshold, never added): areas compare true above the floor. PETITION_STOPS keeps its last stop as the scale's anchor (135 -> 22 px).
export const PETITION_STOPS: [number, number][] = [[0, 3], [135, 22]];   // [sqrt(signatures), radius px]: the floor, then the anchor
export const PETITION_K = PETITION_STOPS[1][1] / PETITION_STOPS[1][0];
export const petitionRadiusExpr = () => ['max', PETITION_STOPS[0][1], ['*', PETITION_K, ['sqrt', ['coalesce', ['get', 'signatures'], 0]]]];
export function petitionRadius(signatures: number): number { return Math.max(PETITION_STOPS[0][1], PETITION_K * Math.sqrt(Math.max(0, signatures))); }
