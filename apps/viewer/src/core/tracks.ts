export type Ease = readonly [x1: number, y1: number, x2: number, y2: number] | 'hold';
/** A keyframe: `u` seconds from the start of its step, the value, and the ease of the segment that STARTS here (default linear). */
export type Key = readonly [u: number, value: number, ease?: Ease];
export const LINEAR: Ease = [1 / 3, 1 / 3, 2 / 3, 2 / 3];

export function bezierY(x1: number, y1: number, x2: number, y2: number, x: number): number {
  const eps = 1e-6;
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = (t: number) => ((ax * t + bx) * t + cx) * t;
  const Y = (t: number) => ((ay * t + by) * t + cy) * t;
  const dX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  let t = x;
  for (let i = 0; i < 8; i++) {
    const err = X(t) - x;
    if (Math.abs(err) < eps) return Y(t);
    const d = dX(t);
    if (Math.abs(d) < eps) break;
    t -= err / d;
  }
  let t0 = 0, t1 = 1;
  t = x;
  if (t < t0) return Y(t0);
  if (t > t1) return Y(t1);
  while (t0 < t1) {
    const v = X(t);
    if (Math.abs(v - x) < eps) return Y(t);
    if (x > v) t0 = t; else t1 = t;
    t = (t1 - t0) * 0.5 + t0;
  }
  return Y(t);
}

/** The value of one track at `u`: held at the first key before it and at the last after it. Keys must rise in `u`. */
export function evalTrack(keys: readonly Key[], u: number): number {
  const n = keys.length;
  if (n === 0) return 0;
  if (u <= keys[0][0]) return keys[0][1];
  if (u >= keys[n - 1][0]) return keys[n - 1][1];
  let i = 0;
  while (keys[i + 1][0] <= u) i++;
  const [u0, v0, ease = LINEAR] = keys[i], [u1, v1] = keys[i + 1];
  if (ease === 'hold') return v0;
  return v0 + (v1 - v0) * bezierY(ease[0], ease[1], ease[2], ease[3], (u - u0) / (u1 - u0));
}

export type Tracks = Record<string, readonly Key[]>;

/** The keys of a track as the state Theatre reads (`getProject(id, { state })`): handles [leftX, leftY, rightX, rightY] are
 *  absolute inside the segment, the right pair of a key and the left pair of the next one being the bezier's two controls. */
export function theatreState(sheet: string, object: string, tracks: Tracks, length: number): unknown {
  return theatreStateOf(sheet, { [object]: tracks }, length);
}

/** The same for several objects of one sheet (the editor has one object per step, all on the clip's clock). */
export function theatreStateOf(sheet: string, objects: Record<string, Tracks>, length: number): unknown {
  const tracksByObject: Record<string, unknown> = {};
  for (const [object, tracks] of Object.entries(objects)) {
    const trackIdByPropPath: Record<string, string> = {}, trackData: Record<string, unknown> = {};
    for (const [prop, keys] of Object.entries(tracks)) {
      const id = `${object}.${prop}`;
      trackIdByPropPath[JSON.stringify(prop.split('.'))] = id;
      trackData[id] = {
        type: 'BasicKeyframedTrack', __debugName: id,
        keyframes: keys.map(([u, value, ease], i) => {
          const incoming = i > 0 ? keys[i - 1][2] : undefined, out = ease ?? LINEAR, inn = incoming ?? LINEAR;
          const l = inn === 'hold' ? LINEAR : inn, r = out === 'hold' ? LINEAR : out;
          return { id: `k${i}`, position: u, value, connectedRight: true, type: out === 'hold' ? 'hold' : 'bezier', handles: [l[2], l[3], r[0], r[1]] };
        }),
      };
    }
    tracksByObject[object] = { trackIdByPropPath, trackData };
  }
  return { sheetsById: { [sheet]: { staticOverrides: { byObject: {} }, sequence: { type: 'PositionalSequence', length, subUnitsPerUnit: 30, tracksByObject } } }, definitionVersion: '0.4.0', revisionHistory: [] };
}

type StateKey = { position: number; value: number; type?: string; handles: [number, number, number, number] };
type State = { sheetsById: Record<string, { sequence?: { tracksByObject: Record<string, { trackIdByPropPath: Record<string, string>; trackData: Record<string, { keyframes: StateKey[] }> }> } }> };

export function tracksFromTheatre(state: unknown, sheet: string, object: string): Tracks {
  const o = (state as State).sheetsById[sheet]?.sequence?.tracksByObject[object];
  const out: Record<string, Key[]> = {};
  if (!o) return out;
  for (const [path, id] of Object.entries(o.trackIdByPropPath)) {
    const ks = o.trackData[id].keyframes;
    out[(JSON.parse(path) as string[]).join('.')] = ks.map((k, i): Key => {
      if (i === ks.length - 1) return [k.position, k.value];
      if (k.type === 'hold') return [k.position, k.value, 'hold'];
      const e: [number, number, number, number] = [k.handles[2], k.handles[3], ks[i + 1].handles[0], ks[i + 1].handles[1]];
      return e.every((v, j) => Math.abs(v - (LINEAR as readonly number[])[j]) < 1e-12) ? [k.position, k.value] : [k.position, k.value, e];
    });
  }
  return out;
}

// -- The camera tracks of a story (MVP of the editor) -------------------------------------------------------------
export const CAM_PROPS = ['lng', 'lat', 'zoom', 'bearing', 'pitch'] as const;
export type CamProp = (typeof CAM_PROPS)[number];
export type CamKeys = Partial<Record<CamProp, Key[]>>;
/** In `stories/<id>.json`: per step (its index in `steps`), keyframes of an OFFSET added to the camera the step already has, in
 *  seconds from the step's start in the full clip. No track, no change: the story plays exactly as it did before the editor. */
export interface StoryTracks { v: 1; steps: Record<string, { camera: { mode?: 'offset'; keys: CamKeys } }> }
/** What a step carries at run time (core/content.ts attaches it): its keys, and the step's fly and duration in the full clip they were written against, so a cut that shortens the step remaps them. */
export interface CamTrack { keys: CamKeys; fly: number; duration: number }

/** A step's flight in the full clip, as cameraAt reads it (no flight for the first step). */
export const flyOfStep = (i: number, duration: number, fly?: number) => (i === 0 ? 0 : Math.max(0.001, Math.min(duration, fly ?? Math.min(3, duration * 0.6))));

/** The authored time of a moment `u` of a cut's step (flight `fly`, length `duration`): a key at u0 in the full clip's step
 *  (flight fly0, length duration0) sits at u0 * fly / fly0 inside the flight and fly + (u0 - fly0) * rest / rest0 after it. */
export function authoredU(u: number, fly: number, duration: number, fly0: number, duration0: number): number {
  const rest = duration - fly, rest0 = duration0 - fly0;
  if (fly !== fly0 || duration !== duration0) {
    if (u < fly) return fly > 0 ? (u * fly0) / fly : 0;
    return fly0 + (rest > 0 ? ((u - fly) * rest0) / rest : 0);
  }
  return u;
}

/** The camera's offset of a step at `u` seconds into it (zero for a property with no keys). */
export function camOffsetAt(tr: CamTrack, u: number, fly: number, duration: number): Record<CamProp, number> {
  const u0 = authoredU(u, fly, duration, tr.fly, tr.duration);
  const out = { lng: 0, lat: 0, zoom: 0, bearing: 0, pitch: 0 };
  for (const p of CAM_PROPS) { const k = tr.keys[p]; if (k?.length) out[p] = evalTrack(k, u0); }
  return out;
}

/** What is wrong with a story's tracks, as sentences (empty when fine). `durations[i]` = step i's length in the full clip. */
export function trackProblems(tracks: unknown, durations: readonly number[]): string[] {
  const bad: string[] = [];
  const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
  if (!isObj(tracks) || tracks.v !== 1 || !isObj(tracks.steps)) return ['tracks: expected { v: 1, steps: {...} }'];
  for (const [si, step] of Object.entries(tracks.steps)) {
    const i = Number(si);
    if (!Number.isInteger(i) || i < 0 || i >= durations.length) { bad.push(`step ${si}: no such step`); continue; }
    const cam = isObj(step) && isObj(step.camera) ? step.camera : null;
    if (!cam || !isObj(cam.keys)) { bad.push(`step ${si}: expected camera.keys`); continue; }
    if (cam.mode !== undefined && cam.mode !== 'offset') bad.push(`step ${si}: mode "${String(cam.mode)}" is not supported yet (offset only)`);
    for (const [prop, keys] of Object.entries(cam.keys)) {
      if (!(CAM_PROPS as readonly string[]).includes(prop)) { bad.push(`step ${si}: unknown property ${prop}`); continue; }
      if (!Array.isArray(keys)) { bad.push(`step ${si} ${prop}: expected a list of keys`); continue; }
      let last = -Infinity;
      keys.forEach((k: unknown, j) => {
        const where = `step ${si} ${prop} key ${j + 1}`;
        if (!Array.isArray(k) || k.length < 2 || k.length > 3 || typeof k[0] !== 'number' || typeof k[1] !== 'number' || !Number.isFinite(k[0]) || !Number.isFinite(k[1])) { bad.push(`${where}: expected [u, value, ease?]`); return; }
        if (k[0] < 0 || k[0] > durations[i] + 1e-9) bad.push(`${where}: u ${k[0]} outside the step (0 to ${durations[i]})`);
        if (k[0] <= last) bad.push(`${where}: u ${k[0]} does not rise (after ${last})`);
        last = k[0];
        const e = k[2];
        if (e !== undefined && e !== 'hold' && !(Array.isArray(e) && e.length === 4 && e.every((n) => typeof n === 'number' && Number.isFinite(n)) && e[0] >= 0 && e[0] <= 1 && e[2] >= 0 && e[2] <= 1)) bad.push(`${where}: ease must be "hold" or four numbers with x in 0 to 1`);
      });
    }
  }
  return bad;
}
