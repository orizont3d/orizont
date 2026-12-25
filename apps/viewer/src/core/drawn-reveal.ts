// Drawn paper: a sheet of paper over the map, on which the city of the view draws itself the way a painter works, in
// four stages: the ink sketch appears in the pen's order, the ink settles, watercolour washes advance with a ragged
// edge and a darker wet rim, and dry back to their final value. Felt paints its time maps by hand; here they come from
// the data: the pen runs along the street network from a point (or by distance, or by the buildings' years), each
// building a little staggered, and the washes spread from the same point outwards. This file is the timing, pure and
// tested; ui/drawn-reveal-gl.ts bakes it into textures and composites the frames.

export const DRAWN = {
  enabled: false,
  /** The sheet: its paper (a warm sheet; '' = the theme's background), its fibres, how opaque it is over the map. */
  paper: '#f3eee0',
  fibres: 0.75,
  sheet: 1,
  /** Where the pen starts and the washes spread from, share of the frame. */
  cx: 0.5,
  cy: 0.55,
  /** Seconds before the pen starts; the ink pass; the ink settling; the washes spreading; a wash drying. */
  delay: 0.2,
  inkTime: 2.6,
  settle: 0.5,
  washTime: 3.6,
  /** 14:36 ("the colours at once, with the lines"): seconds after `delay` when the washes begin; null = after the lines and the settle. */
  washFrom: null as number | null,
  dry: 0.7,
  /** The pen's order: along the streets from the start point, by straight distance, or the buildings by year. */
  order: 'streets' as 'streets' | 'distance' | 'year' | 'length',
  /** Each building's start shifted by up to this share of the ink pass (a hand, not a scanner). */
  stagger: 0.12,
  /** The wash's ragged edge (px), its wet rim's darkening and width (px), how much darker a wet wash reads. */
  rag: 3,
  rim: 0.26,
  rimPx: 2,
  wet: 0.6,
  /** The ink, the line width (px at 1920 wide) and the washes' opacity on the paper. */
  inkColor: '#3b3229',
  line: 1.1,
  washOpacity: 0.5,
  /** By hand: the pen's wobble (px), the washes' granulation and their pigment pooling at the edges. */
  wobble: 1,
  grain: 0.35,
  pool: 0.3,
  /** The trees' ink, lighter than the rest, and how much more it fades where trees crowd (rows, groves). */
  treeInk: 0.45,
  treeCrowd: 0.8,
  /** The drawing thins out into bare paper this far from its start (share of the frame's height; 0 = no vignette). */
  vignette: 0.7,
  /** The shapes from other sources than today's ('' = the place's buildings and trees): the built-up mass
   *  of the 1955 sheet and its marks (map/drawn-scene.ts DrawnFrom). */
  buildingsFrom: '',
  marksFrom: '',
  /** A place source of a sheet's own lines traced from the scan
   *  (pipeline/verify/ziua-06/sheet_strokes.py); the pen draws them in place of today's roads, water and green. */
  strokesFrom: '',
  /** The whole drawn paper fading away over these seconds from the look's start (0 = stays): a step
   *  that keeps the finished drawing and lets it go over the real map. */
  leave: 0,
  /** Seconds into the look before the fade starts (the finished drawing held until then). */
  leaveAt: 0,
  /** The drawing inside the sheet window's circle (core/sheet-window.ts) alone, bare
   *  paper outside; inside, the paper lifts with the ink pass up to `windowReveal`, so the sheet's own ink under the
   *  map shows through as the pen draws. */
  window: false,
  windowReveal: 0.8,
  /** The drawing before this look erased from the
   *  frame's centre outward over `wipe` seconds at this look's start (bare paper inside a growing circle, the old
   *  drawing outside it; 0 = the old drawing goes at once); the new pen waits `delay`, so delay >= wipe. */
  wipe: 0,
  /** This look's finished drawing kept under a name for a later look's window (`windowFrom`); '' = not kept. */
  keep: '',
  /** The kept drawing shown INSIDE the window's circle (bare paper and that drawing, a hard ink edge), this
   *  look's own drawing outside it; '' = the map shows through inside by `windowReveal` (the sheet window of 10:05). */
  windowFrom: '',
  /** The green washes come from today's land cover (OSM); off on a frame that draws an old
   *  sheet (its water is drawn, its forests are not claimed). */
  washGreen: true,
  /** False = the pen traces nothing of today's map (no roads,
   *  water, buildings, green); only a sheet's own marks (houses, trees, orchards) are drawn, over the scanned sheet
   *  the paper lifts off (`reveal`). */
  trace: true,
  /** How far the paper lifts behind the pen's front (0 = not at all; 0.92 = the sheet under the map shows
   *  through with a thin veil of paper left), the front moving from the start point outward over the ink pass. */
  reveal: 0,
  /** This look continues the drawing before it (the same drawing kept, nothing read again): a window step
   *  over the drawing of the step before. */
  continue: false,
  /** The frame before this look tears open from the start
   *  point over `wipe` seconds (ui/torn-paper-draw.ts); how ragged the edge is. */
  tearRough: 0.55,
  /** 13:46: the tear's edge as the portal's (ink and paper: the cut's lit thickness, an inner shadow, a cream glow), or the burnt band kept as a switch. */
  tearEdge: 'burnt-portal' as 'portal' | 'burn' | 'burnt-portal',
  /** ~19:40 (the same symbols on both maps): today's trees drawn as the sheet's orchard signs (the same small crown, the same size), not as measured crowns. */
  treesAsSigns: false,
  /** ~21:00: the green classes drawn (null = every green of the basemap) and their colour ('' = WASH.green); every road at one width, as the sheet's. */
  greenClasses: null as string[] | null,
  greenColor: '',
  roadsEven: false,
  /** The window's edge: 'warm' = a warm light outside the ring
   *  and a soft shadow inside, like a lens; 'ink' = a halo of ink; 'none' = the fine edge alone (v4). */
  windowHalo: 'warm' as 'warm' | 'ink' | 'none',
  /** The window as the vintage lens on the GPU (core/lens.ts): the kept drawing inside a
   *  glass with a burnt edge, over this look's drawing; without WebGL2 the plain window above. */
  windowLens: false,
  /** 13:18: the lens's edge clean (an ink line, a soft shadow); 'burn' = char and ember. */
  lensEdge: 'ink' as 'clean' | 'burn' | 'ink',
  lensFringe: true,
  lensSepia: false,
  lensGrain: true,
  lensGlow: true,
  /** 13:28: no magnification (a portal, not a lens). */
  lensZoom: 1,
  /** The buildings (today's footprints, a sheet's
   *  houses) as one pale wash, no pen outline, each a little grown so close neighbours merge into one patch. */
  buildingsFlat: false,
  /** ~20:40 ("the pen-and-paper theme puts the separate little squares on map 2 too; one theme on both maps"): every building as an outlined square with ONE neutral wash (no colour by year), on the 1955 sheet and today alike. */
  buildingsMono: false,
  /** When this look ends, its finished drawing (without the window) is laid on the map
   *  as a sheet draped on the ground between the frame's corners (map/drawn-sheet.ts), and stays to the clip's end. */
  drape: false,
  /** False = the crowns are washes alone. */
  treeOutline: true,
};
export type DrawnLook = typeof DRAWN;

/** The cause was the wait. The drawing waited for the
 *  view's tiles up to 4 s after the camera landed, and on the engraving's step (a flight, then a tilted view whose
 *  tiles come slowly) the step ended first, so nothing was drawn. The drawing is now read at the latest this many
 *  seconds after landing: what the step leaves for the pen and the washes (3 s), never under 0.6 s, never over 4 s. */
/** The cause: the view was read when the drawing's own
 *  sources were in (the buildings, the sheet), not the BASEMAP's tiles, which give the streets, the water and the
 *  green; at 2560 x 1440 the northern tiles were still in flight. A view is read only when the map's tiles are in
 *  too, or past the deadline. Pure. */
export function viewReadable(o: { tilesLoaded: boolean; sourcesIn: boolean; waited: number; deadline: number }): boolean {
  return (o.tilesLoaded && o.sourcesIn) || o.waited > o.deadline;
}
export function bakeDeadline(stepSeconds: number, flySeconds: number): number {
  // Up to 6 real seconds for the tiles on a long step.
  return Math.max(0.6, Math.min(6, stepSeconds - flySeconds - 3));
}

/** The cause was the wait for the sheet's
 *  sources at the clip's start: the clock ran on blank paper until the drawing was read. Play holds its clock at the
 *  first step's start while the drawing's sources are not in, at most `cap` seconds. Pure. */
export function holdClipStart(ready: boolean, waited: number, cap = 3): boolean { return !ready && waited < cap; }

/** The drawn looks of the steps BEFORE `step` that must be baked
 *  first when the clip opens there: the kept drawing the step's window reads (`windowFrom`), and the step before's
 *  when the step tears it open (`wipe`); each merged over `base` as the app merges a step's look. In order. Pure. */
export function drawnBackfill(steps: { fx?: Record<string, unknown> }[], step: number, base: DrawnLook): { look: DrawnLook; keep: string | null; previous: boolean }[] {
  const lookOf = (i: number): DrawnLook | null => { const d = (steps[i]?.fx as { drawn?: Partial<DrawnLook> } | undefined)?.drawn; return d?.enabled ? ({ ...base, ...d } as DrawnLook) : null; };
  const cur = lookOf(step);
  if (!cur) return [];
  const out: { look: DrawnLook; keep: string | null; previous: boolean }[] = [];
  if (cur.windowFrom) for (let i = step - 1; i >= 0; i--) { const l = lookOf(i); if (l && l.keep === cur.windowFrom) { out.push({ look: l, keep: l.keep, previous: cur.wipe > 0 && i === step - 1 }); break; } }
  if (cur.wipe > 0 && !out.some((o) => o.previous)) { const l = lookOf(step - 1); if (l) out.push({ look: l, keep: l.keep || null, previous: true }); }
  return out;
}

/** 13:46: the second into a look when its lines are all inked and no wash has begun (the frame kept as the
 *  'ink only' drawing behind the tear's edge). Pure. */
export const inkFrameTime = (look: Pick<DrawnLook, 'delay' | 'inkTime' | 'settle'>) => look.delay + look.inkTime + look.settle;

/** The radius (px) of the paper's lifted disc `t` seconds into a look on a w x h frame: from 0 at the
 *  pen's start to past the frame's corners by the end of the ink pass (eased); null when the look does not lift. */
export function revealFront(look: Pick<DrawnLook, 'reveal' | 'delay' | 'inkTime'>, t: number, w: number, h: number): number | null {
  if (!(look.reveal > 0)) return null;
  const k = Math.min(1, Math.max(0, (t - look.delay) / Math.max(0.01, look.inkTime)));
  return (k * k * (3 - 2 * k)) * Math.hypot(w, h) * 0.5 * 1.1;
}

type Pt = [number, number];
/** What the view holds, in screen pixels (map/drawn-scene.ts reads it from the map). */
export interface DrawnInput {
  w: number;
  h: number;
  roads: { line: Pt[]; cls: string; /** A sheet's stroke, ranked longest first (order 'length'). */ rank?: number }[];
  buildings: { ring: Pt[]; year: number | null; id: string }[];
  /** Metres a pixel at the read (the signs' size), and each green's class (park, wood, ...), parallel to `green`. */
  mpp?: number; greenClass?: string[];
  water: Pt[][];
  green: Pt[][];
  /** Trees: where, the crown's radius (px), and whether mapped one by one (OSM) or a treetop of the canopy model;
   *  `symbol`: a sheet's printed orchard sign, drawn at the sign's size, not a measured crown. */
  trees?: { p: Pt; r: number; mapped: boolean; id: string; symbol?: boolean }[];
  /** Areas read off a sheet's signs (the orchards from the tree
   *  signs grouped), each a wash in its own hue; nothing of today's land cover. */
  fields?: { ring: Pt[]; color: string }[];
  houses?: { ring: Pt[]; id: string }[];
}
/** A pen line: its points and, per point, when the pen reaches it (0..1 of the ink pass); its width (px). */
export interface InkLine { pts: Pt[]; t: number[]; width: number; /** A building's outline (only its outside is drawn). */ building?: boolean; /** A tree's crown or leaf tick (lighter ink, fading where trees crowd). */ tree?: boolean }
/** A wash: its ring, its colour, and when the wash front reaches it (0..1 of the wash pass). */
export interface WashArea { ring: Pt[]; color: string; t: number }
export interface DrawnScene { w: number; h: number; lines: InkLine[]; washes: WashArea[]; /** The footprints the scene was built from (the console log). */ buildings?: number }

/** The washes' colours: water, green, and the buildings by their year (unknown = a neutral wash, not a guess). */
export const WASH = { water: '#8fb0c6', green: '#a3b27a', unknown: '#c9bfae', tree: '#8aa462', canopy: '#a7b98a', treeShade: '#5f7a45', treeShadow: '#9a9a86', orchard: '#a9ad74', orchardB: '#b4b27c', houseShade: '#6b665c' };
/** The wash hues painted as one surface (tile-cut or cell-cut polygons meeting edge to edge). */
/** The flat patches in a warm grey that reads on the paper (#cbc8bd), not a tone of it. */
export const WASH_FLAT = '#8f8878';
export const WASH_UNION = new Set([WASH.green, WASH.orchard, WASH.orchardB, WASH_FLAT, WASH.water]);

export const SHEET_LOOK = {
  inkColor: '#4a4740', line: 1.1, washOpacity: 0.55, paper: '#cbc8bd', fibres: 0.75,
  buildingsFlat: true, buildingsMono: false, washGreen: true, greenClasses: ['park', 'wood', 'forest', 'orchard', 'garden'], greenColor: WASH.orchard,
  treesAsSigns: true, treeOutline: false, roadsEven: true,
} as const;
export const SHEET_LOOK_KEYS = Object.keys(SHEET_LOOK) as (keyof typeof SHEET_LOOK)[];

/** A polygon from a vector tile is cut
 *  at the tile's edge, so its ring has long straight segments on the edge that are no shore. The ring's segments
 *  that are axis-aligned and longer than `edgePx` are dropped, and what is left comes back as open lines for the pen.
 *  Pure. */
export function shoreLines(ring: Pt[], edgePx = 40): Pt[][] {
  const out: Pt[][] = []; let cur: Pt[] = [];
  const closed = ring.length > 2 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring : [...ring, ring[0]];
  for (let i = 0; i < closed.length - 1; i++) {
    const a = closed[i], b = closed[i + 1];
    const edge = (Math.abs(a[0] - b[0]) < 0.6 || Math.abs(a[1] - b[1]) < 0.6) && Math.hypot(a[0] - b[0], a[1] - b[1]) > edgePx;
    if (edge) { if (cur.length > 1) out.push(cur); cur = []; continue; }
    if (!cur.length) cur.push(a); cur.push(b);
  }
  if (cur.length > 1) out.push(cur);
  return out;
}

/** The cause was the clock. A look
 *  that continues the drawing kept the drawing but restarted its clock at the step, so the pen drew it again from
 *  nothing. A continuing look renders the finished drawing. Pure. */
// ~19:40 ("the burn starts with the lines drawn, only then the colours, painted selectively as on map 1"):
// a look that comes in through the tear runs its OWN schedule on the step's clock: its lines whole at once (inkTime
// near 0, seen as the edge passes), its washes from `washFrom` (after the edge has reached the corners) in their
// painted order, as the first map's. A continued look stays finished.
export const drawnClock = (look: Pick<DrawnLook, 'continue'> & Partial<Pick<DrawnLook, 'wipe'>>, t: number) => (look.continue ? Infinity : t);
// 12:55 ("no blank page; the second map already there as the old one burns"): a look that comes in
// through the tear shows its finished drawing inside the hole from the first frame (nothing drawn from zero).

/** A finished drawing follows the map out:
 *  two ground points read at the bake and where they are on the screen now give the drawing's move, scale and turn
 *  (a similarity, as the app's own drawn paper follows the map). Pure: a, b, c, d, e, f of a 2D matrix. */
export function followMatrix(was: [Pt, Pt], now: [Pt, Pt]): [number, number, number, number, number, number] | null {
  const vo = [was[1][0] - was[0][0], was[1][1] - was[0][1]], vp = [now[1][0] - now[0][0], now[1][1] - now[0][1]];
  const lo = Math.hypot(vo[0], vo[1]); if (!(lo > 1e-6)) return null;
  const s = Math.hypot(vp[0], vp[1]) / lo, r = Math.atan2(vp[1], vp[0]) - Math.atan2(vo[1], vo[0]);
  if (!Number.isFinite(s) || !Number.isFinite(r)) return null;
  const a = s * Math.cos(r), b = s * Math.sin(r);
  // x' = a x - b y + e, y' = b x + a y + f, with was[0] going to now[0].
  return [a, b, -b, a, now[0][0] - (a * was[0][0] - b * was[0][1]), now[0][1] - (b * was[0][0] + a * was[0][1])];
}
/** How much of the drawing stays on the zoom-out at the map's zoom: whole above `from`, gone by `to` (the city small). */
export const flyOutPaper = (zoom: number, from = 11, to = 8.5) => Math.max(0, Math.min(1, (zoom - to) / (from - to)));
/** On a fly-out
 *  that is not draped, the drawing dissolves into the theme's own map over FLY_OUT_DISSOLVE seconds at the fly-out's
 *  start, while the camera is still close, so the zoom-out runs in ONE style to the globe. Pure. */
export const FLY_OUT_DISSOLVE = 1.2;
export const flyOutDissolve = (t: number) => { const k = Math.min(1, Math.max(0, t / FLY_OUT_DISSOLVE)); return 1 - k * k * (3 - 2 * k); };

/** A ring grown by `k` round its centroid. */
/** The bounding box of a ring: x0, y0, x1, y1. */
export function bbox(ring: Pt[]): [number, number, number, number] { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of ring) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; } return [x0, y0, x1, y1]; }
/** A ring's area in px² (shoelace, absolute). */
export function ringArea(ring: Pt[]): number { let a = 0; for (let i = 0; i < ring.length; i++) { const [x0, y0] = ring[i], [x1, y1] = ring[(i + 1) % ring.length]; a += x0 * y1 - x1 * y0; } return Math.abs(a) / 2; }
/** ~21:00: a flat building's patch: a small one (under about three signs' area) becomes the
 *  sheet's square sign at its centroid; a large one keeps its outline shrunk by about a pixel towards its centroid,
 *  so neighbours stay apart. Pure. */
export function flatPatch(ring: Pt[], signHalf: number): Pt[] {
  const a = ringArea(ring);
  if (a < (2 * signHalf) ** 2 * 3) { const [x, y] = centroid(ring), s = signHalf; return [[x - s, y - s], [x + s, y - s], [x + s, y + s], [x - s, y + s]]; }
  const r = Math.sqrt(a / Math.PI);
  return grown(ring, Math.max(0.5, 1 - 1.2 / r));
}
export function grown(ring: Pt[], k: number): Pt[] {
  const c = centroid(ring);
  return ring.map(([x, y]) => [c[0] + (x - c[0]) * k, c[1] + (y - c[1]) * k] as Pt);
}
export function yearWash(year: number | null): string {
  if (!year || year <= 0) return WASH.unknown;
  if (year < 1850) return '#c07a5c';
  if (year < 1919) return '#d29a6a';
  if (year < 1950) return '#dcb47c';
  if (year < 1990) return '#b6b294';
  return '#9fb0bb';
}

const MAJOR = new Set(['motorway', 'trunk', 'primary', 'secondary']);
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
const centroid = (r: Pt[]): Pt => { let x = 0, y = 0; for (const p of r) { x += p[0]; y += p[1]; } return [x / r.length, y / r.length]; };

/** When the pen reaches each road point: shortest path along the network from the point nearest (cx, cy); a part not
 *  joined to it starts where it comes closest, as if the pen were lifted (a jump costs 1.5 x the straight distance). */
export function networkTimes(roads: Pt[][], cx: number, cy: number): number[][] {
  const key = (p: Pt) => `${Math.round(p[0] / 2)},${Math.round(p[1] / 2)}`;
  const id = new Map<string, number>();
  const xy: Pt[] = [];
  const adj: [number, number][][] = [];
  const node = (p: Pt) => { const k = key(p); let i = id.get(k); if (i === undefined) { i = xy.length; id.set(k, i); xy.push(p); adj.push([]); } return i; };
  const ids = roads.map((l) => l.map(node));
  for (const l of ids) for (let i = 1; i < l.length; i++) {
    const a = l[i - 1], b = l[i];
    if (a === b) continue;
    const d = Math.hypot(xy[a][0] - xy[b][0], xy[a][1] - xy[b][1]);
    adj[a].push([b, d]); adj[b].push([a, d]);
  }
  const dist = xy.map(([x, y]) => Math.hypot(x - cx, y - cy) * 1.5);
  let near = 0;
  for (let i = 1; i < xy.length; i++) if (dist[i] < dist[near]) near = i;
  if (xy.length) dist[near] /= 1.5;
  // Dijkstra with a binary heap, every node seeded with its jump cost.
  const heap: [number, number][] = [];
  const push = (d: number, i: number) => { heap.push([d, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0]; const last = heap.pop()!; if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  for (let i = 0; i < xy.length; i++) push(dist[i], i);
  const done = new Uint8Array(xy.length);
  while (heap.length) {
    const [d, i] = pop();
    if (done[i] || d > dist[i]) continue;
    done[i] = 1;
    for (const [j, w] of adj[i]) if (d + w < dist[j]) { dist[j] = d + w; push(dist[j], j); }
  }
  return ids.map((l) => l.map((i) => dist[i]));
}

/** The scene with its times: the pen lines (roads, building outlines, shores) and the washes, all from the data. */
export function timeScene(input: DrawnInput, cx: number, cy: number, look: Pick<DrawnLook, 'order' | 'stagger' | 'line'> & Partial<Pick<DrawnLook, 'washGreen' | 'trace' | 'buildingsFlat' | 'buildingsMono' | 'treeOutline' | 'greenClasses' | 'greenColor' | 'roadsEven'>>): DrawnScene {
  // A look that traces nothing of today's map keeps only the sheet's own marks and areas.
  if (look.trace === false) input = { ...input, roads: [], water: [], green: [], buildings: input.houses ? input.buildings.filter((b) => b.id.startsWith('h')) : [] };
  const scale = Math.max(1, input.w / 1920);
  const far = Math.hypot(input.w, input.h) || 1;
  const straight = (p: Pt) => Math.hypot(p[0] - cx, p[1] - cy) / far;
  // Roads: along the network, or by distance; normalised to 0..0.85 so the buildings round the edges finish last.
  // A sheet's strokes by rank (the longest first: rivers, roads, the railway, then the short outlines), each
  // drawn along itself over a short stretch of the pass.
  const n = Math.max(1, input.roads.length);
  const raw = look.order === 'length' ? input.roads.map((r, i) => { const s0 = ((r.rank ?? i) / n) * 0.75 * (look.line > 0 ? 1 : 1), len = r.line.length; return r.line.map((_, k) => (s0 + (0.1 * k) / Math.max(1, len - 1)) * 1000); }) : look.order === 'streets' ? networkTimes(input.roads.map((r) => r.line), cx, cy) : input.roads.map((r) => r.line.map((p) => straight(p) * far));
  let max = 0;
  for (const l of raw) for (const v of l) max = Math.max(max, v);
  const roadT = raw.map((l) => l.map((v) => (max > 0 ? (v / max) * 0.85 : 0)));
  // Every road at one width, as the sheet's (roadsEven), else the major ones wider.
  const lines: InkLine[] = input.roads.map((r, i) => ({ pts: r.line, t: roadT[i], width: look.line * scale * (!look.roadsEven && MAJOR.has(r.cls) ? 1.8 : 1) }));
  // Buildings: by year (old first, the unknown last), or by distance; each outline drawn quickly, a little staggered.
  const years = input.buildings.map((b) => b.year ?? 0).filter((y) => y > 0).sort((a, b) => a - b);
  const yearRank = (y: number | null) => { if (!y || !years.length) return 0.9; let lo = 0, hi = years.length; while (lo < hi) { const m = (lo + hi) >> 1; if (years[m] < y) lo = m + 1; else hi = m; } return (lo / years.length) * 0.85; };
  for (const b of input.buildings) {
    if (b.ring.length < 3 || look.buildingsFlat) continue; // flat: no pen outline
    const start = Math.min(0.97, (look.order === 'year' ? yearRank(b.year) : Math.min(0.85, straight(centroid(b.ring)) * 1.4)) + hash(b.id) * look.stagger);
    lines.push({ pts: [...b.ring, b.ring[0]], t: b.ring.map((_, k) => start + (0.03 * k) / b.ring.length).concat(start + 0.03), width: look.line * scale * 0.8, building: true });
  }
  // The shores inked without the tiles' edges (shoreLines); the wash keeps the whole ring.
  for (const r of input.water) if (r.length > 2) { const s = Math.min(0.9, straight(centroid(r)) * 1.4); for (const l of shoreLines(r)) lines.push({ pts: l, t: l.map(() => s), width: look.line * scale * 1.3 }); }
  // Trees: a crown as a loose loop of the pen (mapped trees only; a crown too small to draw stays a wash); the
  // canopy model's treetops only as a paler wash, never inked (a model, not a mapped tree).
  // Each tree from its own seed (its id): a crown of 6-10 scallops like a cloud, each bump its own size, a little
  // lopsided; the pen goes round most of it and leaves a gap (a sketch, not a stencil), then adds two or three short
  // leaf ticks on the shade side (down-right, away from the light).
  type Tree = NonNullable<DrawnInput['trees']>[number];
  const crown = (t: Tree, grow = 1, dx = 0, dy = 0, squash = 1): Pt[] => {
    const h = (k: string) => hash(`${t.id}:${k}`);
    const bumps = 6 + Math.floor(h('n') * 5), turn = h('a') * Math.PI * 2, out: Pt[] = [];
    const sizes = Array.from({ length: bumps }, (_, b) => 0.75 + 0.5 * h(`b${b}`));
    // A sheet's sign (ten thousand of them on the 1955 frame) with half the points: a few pixels wide, nobody sees more.
    const steps = bumps * (t.symbol ? 3 : 6);
    for (let k = 0; k < steps; k++) {
      const f = k / steps, a = turn + f * Math.PI * 2, b = Math.floor(f * bumps), local = f * bumps - b;
      const r = t.r * grow * (0.78 + 0.22 * Math.sin(local * Math.PI) * sizes[b]) * (1 + 0.12 * Math.cos(a - h('l') * 6));
      out.push([t.p[0] + dx + Math.cos(a) * r, t.p[1] + dy + Math.sin(a) * r * squash]);
    }
    return out;
  };
  // A small building is a square of the sheet's sign (half-side `signHalf`), a large one keeps its real outline,
  // shrunk by about a pixel so neighbours stay apart; never a pen outline on a flat patch.
  const signHalf = Math.max(5 / (input.mpp ?? 1), 2.4 * scale);
  // Every mapped tree of the frame, thinned only where its sign would sit on a building or on another sign
  // (deterministic: in the input's order, a grid of what is placed).
  const placed = new Map<string, Pt[]>(), cellPx = Math.max(8, signHalf * 4);
  const cellOf = (p: Pt) => `${Math.floor(p[0] / cellPx)}:${Math.floor(p[1] / cellPx)}`;
  const boxes = new Map<string, [number, number, number, number][]>();
  if (look.buildingsFlat) for (const b of input.buildings) { const bb = bbox(b.ring); for (let gx = Math.floor(bb[0] / cellPx); gx <= Math.floor(bb[2] / cellPx); gx++) for (let gy = Math.floor(bb[1] / cellPx); gy <= Math.floor(bb[3] / cellPx); gy++) { const k = `${gx}:${gy}`; const l = boxes.get(k); if (l) l.push(bb); else boxes.set(k, [bb]); } }
  const free = (t: Tree): boolean => {
    if (!t.symbol) return true;
    const [x, y] = t.p, r = t.r;
    for (const bb of boxes.get(cellOf(t.p)) ?? []) if (x >= bb[0] - r && x <= bb[2] + r && y >= bb[1] - r && y <= bb[3] + r) return false;
    const gx = Math.floor(x / cellPx), gy = Math.floor(y / cellPx);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const q of placed.get(`${gx + dx}:${gy + dy}`) ?? []) if (Math.hypot(q[0] - x, q[1] - y) < 2 * r) return false;
    const k = cellOf(t.p), l = placed.get(k); if (l) l.push(t.p); else placed.set(k, [t.p]);
    return true;
  };
  const trees = (input.trees ?? []).filter(free).map((t) => ({ t, ring: crown(t) }));
  for (const { t, ring } of trees) {
    if (!t.mapped || t.r < 2 || look.treeOutline === false || t.symbol) continue; // The crowns as colour alone
    const s = Math.min(0.97, Math.min(0.85, straight(t.p) * 1.4) + hash(t.id) * look.stagger);
    const gap = Math.floor(ring.length * (0.08 + 0.12 * hash(`${t.id}:gap`)));
    const start = Math.floor(hash(`${t.id}:s`) * ring.length);
    const open: Pt[] = Array.from({ length: ring.length - gap }, (_, k) => ring[(start + k) % ring.length]);
    lines.push({ pts: open, t: open.map((_, k) => s + (0.025 * k) / open.length), width: look.line * scale * 0.7, tree: true });
    if (t.r >= 5) for (let k = 0; k < 3; k++) {
      // A leaf tick: a short curve inside the crown, towards its shade side.
      const a = Math.PI * (0.05 + 0.4 * hash(`${t.id}:t${k}`)), r0 = t.r * (0.3 + 0.35 * hash(`${t.id}:r${k}`)), len = t.r * 0.35;
      const c: Pt = [t.p[0] + Math.cos(a) * r0, t.p[1] + Math.sin(a) * r0];
      const tick: Pt[] = [0, 1, 2, 3].map((q) => { const u = q / 3 - 0.5; return [c[0] + u * len, c[1] - Math.sin((q / 3) * Math.PI) * len * 0.35]; });
      lines.push({ pts: tick, t: tick.map(() => s + 0.03), width: look.line * scale * 0.55, tree: true });
    }
  }
  // Washes: from the same point outwards, staggered a little; water and green first under the buildings.
  const washT = (r: Pt[], id: string) => Math.min(1, straight(centroid(r)) * 1.3 + hash(id) * 0.08);
  const washes: WashArea[] = [
    ...input.water.map((r, i) => ({ ring: r, color: WASH.water, t: washT(r, `w${i}`) })),
    // Only the green classes asked (parks, woods, orchards), in the colour asked (the sheet's orchards).
    ...(look.washGreen === false ? [] : input.green.map((r, i) => ({ ring: r, color: look.greenColor || WASH.green, t: washT(r, `g${i}`), cls: input.greenClass?.[i] ?? '' })).filter((g) => !look.greenClasses || look.greenClasses.includes(g.cls)).map(({ ring, color, t }) => ({ ring, color, t }))),
    ...(input.fields ?? []).map((f, i) => ({ ring: f.ring, color: f.color, t: washT(f.ring, `f${i}`) })),
    ...input.buildings.map((b) => (look.buildingsFlat ? { ring: flatPatch(b.ring, signHalf), color: WASH_FLAT, t: washT(b.ring, b.id) } : { ring: b.ring, color: look.buildingsMono ? WASH.unknown : yearWash(b.year), t: washT(b.ring, b.id) })),
    // A tree's wash in three touches: its shadow on the ground (flattened, down-right), the crown, a darker shade on
    // its lower right; the canopy model's treetops only a paler crown.
    ...trees.flatMap(({ t, ring }) => {
      const at = washT(ring, t.id);
      if (!t.mapped) return [{ ring, color: WASH.canopy, t: at }];
      return [
        { ring: crown(t, 1, t.r * 0.45, t.r * 0.55, 0.55), color: WASH.treeShadow, t: at },
        { ring, color: WASH.tree, t: at },
        { ring: crown(t, 0.6, t.r * 0.28, t.r * 0.3), color: WASH.treeShade, t: Math.min(1, at + 0.03) },
      ];
    }),
  ];
  return { w: input.w, h: input.h, lines, washes, buildings: input.buildings.length };
}

/** The stage at `t` seconds since the effect started: 'ink' while the pen draws, 'settle', 'wash', then 'dry' (done). */
export function drawnStage(look: Pick<DrawnLook, 'delay' | 'inkTime' | 'settle' | 'washTime' | 'dry'>, t: number): 'wait' | 'ink' | 'settle' | 'wash' | 'dry' {
  const s = t - look.delay;
  if (s < 0) return 'wait';
  if (s < look.inkTime) return 'ink';
  if (s < look.inkTime + look.settle) return 'settle';
  if (s < look.inkTime + look.settle + look.washTime + look.dry) return 'wash';
  return 'dry';
}

/** Seconds from the start to the last wash dried: the frames stop after it. */
/** The drawn paper's opacity `t` seconds into its look: 1, or fading to 0 over `leave` (eased) when it is set. */
export function drawnLeave(look: Pick<DrawnLook, 'leave'> & { leaveAt?: number }, t: number): number {
  if (!(look.leave > 0)) return 1;
  const k = Math.min(1, Math.max(0, (t - (look.leaveAt ?? 0)) / look.leave));
  return 1 - k * k * (3 - 2 * k);
}
/** The wipe's radius (px) `t` seconds into a look on a w x h frame: eased from 0 to the frame's diagonal over
 *  `wipe` seconds; null once the wipe is over (or when the look has none). */
export function wipeRadius(look: Pick<DrawnLook, 'wipe'>, t: number, w: number, h: number): number | null {
  if (!(look.wipe > 0) || t >= look.wipe) return null;
  const k = Math.max(0, t / look.wipe), e = k * k * (3 - 2 * k);
  return e * Math.hypot(w, h) * 0.5 * 1.02;
}
/** How much of the paper inside the window has lifted `t` seconds into the look (eased over the ink pass). */
export function windowRevealAt(look: Pick<DrawnLook, 'delay' | 'inkTime' | 'windowReveal'>, t: number): number {
  const k = Math.min(1, Math.max(0, (t - look.delay) / Math.max(0.01, look.inkTime)));
  return look.windowReveal * k * k * (3 - 2 * k);
}
/** When the washes begin (seconds after `delay`): the look's own `washFrom`, else after the lines and the settle. Pure. */
export const washFrom = (look: Pick<DrawnLook, 'inkTime' | 'settle'> & { washFrom?: number | null }) => (look.washFrom !== null && look.washFrom !== undefined && look.washFrom >= 0 ? look.washFrom : look.inkTime + look.settle);
export const drawnLength = (look: Pick<DrawnLook, 'delay' | 'inkTime' | 'settle' | 'washTime' | 'dry'> & { washFrom?: number | null }) => look.delay + Math.max(look.inkTime + look.settle, washFrom(look) + look.washTime) + look.dry;
