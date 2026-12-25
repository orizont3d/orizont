// `still=1` in the link freezes the start scene for captures: no globe turn, no cloud drift, no flare; the same frame
// at 0 s and at 10 s. `only=map` stops the globe's own turn (the clouds go on), read from the link too so the turn
// cannot outlive a stale prop.
const q = () => (typeof location === "undefined" ? new URLSearchParams() : new URLSearchParams(location.search));
// still=1 read once, at load: the link is rewritten later (core/url-state.ts keeps it, but the scene does not rely on that).
const STILL = q().get("still") === "1";
export const frozen = () => STILL;
export const onlyMap = () => q().get("only") === "map";
