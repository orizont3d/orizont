// The surveyed visible area revealed outward from the viewpoint, a front growing to the analysis' radius, with a
// thin ring at that radius. Pure: the look, the state at u seconds into the step, the clip's clock, the ring's
// geometry.

export const VIEWSHED_REVEAL = {
  enabled: false,
  /** Seconds before the front leaves the viewpoint. */
  delay: 0.6,
  /** Seconds the front takes to reach the radius. */
  seconds: 6.5,
  /** The analysis' radius, km (the pipeline's MAX_DISTANCE_M); the front stops there and the ring is drawn there. */
  radiusKm: 20,
  /** The soft edge of the front, as a share of the radius. */
  edge: 0.06,
  /** The area's opacity once revealed (the theme's accent). */
  opacity: 0.38,
  /** The ring at the radius: its opacity (0 = none). */
  ring: 0.55,
  /** 'radial': a front growing outward; 'sweep': a beam turning clockwise from `fromBearing` (a radar, a lighthouse). */
  mode: 'radial' as 'radial' | 'sweep',
  /** The sweep's first bearing, degrees clockwise from north. */
  fromBearing: 0,
  /** The area: the hill's viewshed (the place's first viewpoint) or the square's street-level isovist. */
  source: 'viewshed' as 'viewshed' | 'isovist',
  /** 'city' takes the radius from the place's boundary (its farthest point from the centre,
   *  over `radiusKm`) and draws the boundary's outline in place of the ring. */
  bound: '' as '' | 'city',
  /** Another file of the place's data in place of its viewshed source (`viewshed-dsm.pmtiles`:
   *  the deck's view on the terrain and the buildings), same layer name. */
  file: '',
  /** The buildings' flag (the tiles' property,
   *  the pipeline's seen_cetatuia / seen_unirii) coloured in the accent as the front passes them (three/roof-layer.ts,
   *  their roofs and a wall skin); '' = the ground alone. */
  seenKey: '',
  /** The front's head, a share of the radius (or of the turn)
   *  behind the front drawn brighter (the accent lightened towards white, nearly opaque), fading into the area's own
   *  opacity; 0 = none. */
  head: 0.08,
  /** The ring's / the boundary's own colour
   *  ('' = the accent). */
  ringColor: '',
};

/** The farthest point of an area's rings from (lng, lat), km. */
export function farthestKm(lng: number, lat: number, rings: [number, number][][]): number {
  const kx = 111.32 * Math.cos((lat * Math.PI) / 180), ky = 110.574;
  return Math.max(0, ...rings.flat().map(([x, y]) => Math.hypot((x - lng) * kx, (y - lat) * ky)));
}
export type ViewshedRevealLook = typeof VIEWSHED_REVEAL;
export interface ViewshedRevealState { /** The front's radius, 0..1 of radiusKm. */ front: number; /** The ring's fade-in, 0..1. */ ring: number }

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** The state `u` seconds into the step: the ring comes in over the delay, the front eases out to the radius. */
export function revealState(u: number, look: ViewshedRevealLook): ViewshedRevealState {
  return { front: smooth((u - look.delay) / Math.max(0.01, look.seconds)), ring: smooth(u / Math.max(0.01, look.delay)) };
}

/** The seconds the whole reveal takes (the live clock runs until then). */
export const revealEnd = (look: ViewshedRevealLook) => look.delay + look.seconds;

/** How much of a point at `d` km is shown behind a front at `front` (0..1 of the radius): 1 inside, 0 outside, the
 *  soft edge between (the layer's formula). */
export function shownAt(d: number, front: number, look: Pick<ViewshedRevealLook, 'radiusKm' | 'edge'>): number {
  // The front runs one edge past the radius, so at 1 the whole area inside it is shown.
  const e = Math.max(1e-6, look.edge * look.radiusKm), r = front * (look.radiusKm + e);
  if (d > look.radiusKm) return 0;
  return 1 - smooth((d - r + e) / e);
}

/** How much of a point at `bearing` degrees is shown behind a beam at `front` (0..1 of a full turn from
 *  `fromBearing`): the same soft edge, as a share of the turn. */
export function sweptAt(bearing: number, front: number, look: Pick<ViewshedRevealLook, 'edge' | 'fromBearing'>): number {
  const a = (((bearing - look.fromBearing) % 360) + 360) % 360 / 360, e = Math.max(1e-6, look.edge);
  return 1 - smooth((a - front * (1 + e) + e) / e);
}

/** A point's share of the reveal: by its distance (radial) or its bearing (sweep), never past the radius. */
export function revealedAt(km: number, bearing: number, front: number, look: Pick<ViewshedRevealLook, 'radiusKm' | 'edge' | 'mode' | 'fromBearing'>): number {
  if (km > look.radiusKm) return 0;
  return look.mode === 'sweep' ? sweptAt(bearing, front, look) : shownAt(km, front, look);
}

/** A mask's pixels bucketed by the value the front moves along (km, or the turn's share for a
 *  sweep), so a frame recomputes only the band the front crossed; returns the frame's update: the alphas (every 4th byte
 *  of `rgba`, the opacity `a` 0-255) from the front at `from` (-1: none yet, every pixel) to the front at `to`. */
const BINS = 4096;
export function revealBand(mask: { inside: Uint8Array; km: Float32Array; deg: Float32Array }, look: Pick<ViewshedRevealLook, 'radiusKm' | 'edge' | 'mode' | 'fromBearing'> & { head?: number }, rgb?: [number, number, number]) {
  const sweep = look.mode === 'sweep', max = sweep ? 1 : look.radiusKm, n = mask.inside.length;
  const val = (o: number) => (sweep ? ((((mask.deg[o] - look.fromBearing) % 360) + 360) % 360) / 360 : mask.km[o]);
  const bin = (v: number) => Math.min(BINS - 1, Math.max(0, Math.floor((v / max) * BINS)));
  const starts = new Uint32Array(BINS + 1);
  for (let o = 0; o < n; o++) if (mask.inside[o]) starts[bin(val(o)) + 1]++;
  for (let i = 1; i <= BINS; i++) starts[i] += starts[i - 1];
  const order = new Uint32Array(starts[BINS]), at = starts.slice();
  for (let o = 0; o < n; o++) if (mask.inside[o]) order[at[bin(val(o))]++] = o;
  const edge = sweep ? look.edge : look.edge * look.radiusKm;
  const posOf = (front: number) => (sweep ? front * (1 + look.edge) : front * (look.radiusKm + edge));
  // The head, `head` of the radius (or the turn) behind the front's edge, brighter: its pixels' colour lightened
  // towards white and nearly opaque, fading back to the area's own over its length (the colour bytes written too).
  const hw = (look.head ?? 0) * max, headOn = hw > 0 && !!rgb;
  return (rgba: Uint8ClampedArray | Uint8Array, a: number, from: number, to: number) => {
    const lo = from < 0 ? 0 : Math.min(posOf(from), posOf(to)) - edge - hw, hi = from < 0 ? max : Math.max(posOf(from), posOf(to));
    const front = posOf(to) - edge;
    for (let b = bin(Math.max(0, lo)); b <= bin(Math.min(max, hi)); b++) {
      for (let i = starts[b]; i < starts[b + 1]; i++) {
        const o = order[i], r = revealedAt(mask.km[o], mask.deg[o], to, look as ViewshedRevealLook);
        if (!headOn) { rgba[o * 4 + 3] = Math.round(a * r); continue; }
        const v = val(o), w = v <= front && r > 0 ? Math.max(0, 1 - (front - v) / hw) : 0;
        const p = o * 4, light = 0.6 * w;
        rgba[p] = Math.round(rgb![0] + (255 - rgb![0]) * light); rgba[p + 1] = Math.round(rgb![1] + (255 - rgb![1]) * light); rgba[p + 2] = Math.round(rgb![2] + (255 - rgb![2]) * light);
        rgba[p + 3] = Math.round(Math.max(a * r, 242 * w * r));
      }
    }
  };
}

/** A circle of `km` around (lng, lat) on the sphere, `n` points closed (the ring). */
export function ringAround(lng: number, lat: number, km: number, n = 192): [number, number][] {
  const R = 6371.0088, d = km / R, la = (lat * Math.PI) / 180, lo = (lng * Math.PI) / 180;
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const b = (2 * Math.PI * i) / n;
    const la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(b));
    const lo2 = lo + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(la2));
    out.push([(lo2 * 180) / Math.PI, (la2 * 180) / Math.PI]);
  }
  return out;
}

/** Where the front is, published by the map's reveal each frame for the layers that colour the buildings with
 *  it (the roofs layer): the centre, the front (0..1 of the radius, or of the turn) and the look it moves on. */
export interface RevealFront { lng: number; lat: number; front: number; look: Pick<ViewshedRevealLook, 'radiusKm' | 'edge' | 'mode' | 'fromBearing'> }
let frontNow: RevealFront | null = null;
export function publishFront(f: RevealFront | null) { frontNow = f; }
export const revealFrontNow = () => frontNow;

let current: number | null = null;
let listener: ((u: number) => void) | null = null;
/** The seconds into the reveal's step (null: no clip is driving it). */
export function setViewshedReveal(u: number | null) { if (u === current) return; current = u; if (u !== null) listener?.(u); }
export const viewshedRevealNow = () => current;
export function onViewshedReveal(fn: ((u: number) => void) | null) { listener = fn; }
