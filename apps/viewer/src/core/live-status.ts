// The online services the page reads while it runs (the data catalog's "Live" part, F1): when each last answered,
// and whether its last try failed, as seen by this browser. Nothing is sent anywhere; a service never read stays
// "not read yet", and a failure is said, never covered by an older answer without its time.
export type LiveId = 'basemap' | 'terrain' | 'night-lights' | 'quakes' | 'arcgis' | 'satellites' | 'daily-imagery' | 'wind' | 'aircraft' | 'fires' | 'air' | 'ships';

export interface LiveState { ok?: Date; failed?: Date }

const state = new Map<LiveId, LiveState>();
const listeners = new Set<() => void>();
let version = 0;
/** Bumped on every change (a stable snapshot for React's useSyncExternalStore). */
export const liveVersion = () => version;

export function markLive(id: LiveId, ok: boolean, at = new Date()) {
  const s = { ...(state.get(id) ?? {}) };
  // A tile source answers many times a second: a new answer counts once per 5 s unless it ends a failure.
  if (ok && s.ok && at.getTime() - s.ok.getTime() < 5000 && !(s.failed && s.failed > s.ok)) return;
  if (ok) s.ok = at; else s.failed = at;
  state.set(id, s);
  version++;
  listeners.forEach((f) => f());
}

export const liveState = (id: LiveId): LiveState => state.get(id) ?? {};

export function onLive(f: () => void): () => void {
  listeners.add(f);
  return () => { listeners.delete(f); };
}

/** The map's sources that are live services: the basemap's vector tiles, the terrain, the globe's night lights. */
export function liveOfSource(sourceId: string, type: string | undefined): LiveId | null {
  if (sourceId === 'home/lights') return 'night-lights';
  if (sourceId === 'global/imagery') return 'daily-imagery';
  if (type === 'raster-dem' || sourceId.endsWith('/terrain')) return 'terrain';
  if (type === 'vector' && !sourceId.includes('/')) return 'basemap';
  return null;
}

/** "14:02, 3 min ago" / "not read yet" / "failed at 14:05": the last answer and a failure after it. */
export function liveLabel(s: LiveState, now: Date, lang: 'ro' | 'en'): string {
  const hm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const failedLast = s.failed && (!s.ok || s.failed > s.ok);
  if (failedLast) return lang === 'ro' ? `nu a răspuns la ${hm(s.failed!)}${s.ok ? `; ultimul răspuns ${hm(s.ok)}` : ''}` : `failed at ${hm(s.failed!)}${s.ok ? `; last answer ${hm(s.ok)}` : ''}`;
  if (!s.ok) return lang === 'ro' ? 'necitit încă' : 'not read yet';
  const min = Math.max(0, Math.round((now.getTime() - s.ok.getTime()) / 60000));
  return lang === 'ro' ? `${hm(s.ok)}, acum ${min} min` : `${hm(s.ok)}, ${min} min ago`;
}

/** The last try failed (after any answer). */
export const liveFailed = (s: LiveState): boolean => !!s.failed && (!s.ok || s.failed > s.ok);

/** The time of the answer a layer may show as current: null when it never answered or its last try failed ("no data",
 *  never an older answer presented as now). */
export const liveCurrentAt = (s: LiveState): Date | null => (s.ok && !liveFailed(s) ? s.ok : null);
