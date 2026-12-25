// Recorded live snapshots for clips (GLOBAL-VIEW F6, spec 5 and 6.6): one JSON per story with what every live layer
// said at one moment (satellite elements and their epoch, the imagery day and its tile template, the aircraft, fires,
// air and ships points with their read times, the wind field), each with its source, tier and kind. In an export every
// live layer reads ONLY from this file (playLive, which calls nothing); a story names its snapshot with
// `fx.liveSnapshot`; a missing or unreadable snapshot is "no data", never a live call. Recording is a separate act the
// user runs locally (tools/record-live.mjs); the commercial profile never records or plays a layer of tier B or D.
import { liveSource, type GlobeView, type LiveSource, type Snapshot } from './live-source';
import type { LiveId } from './live-status';
import type { Profile, Tier } from './profile';
import { GLOBE_LAYERS, layersFor, recordGlobal, type GlobalFixture, type GlobeData, type GlobeLayerId } from './global-layers';
import { playSatellites, recordSatellites, type SatElements } from './live-satellites';
import type { Quake } from './quakes';
import type { WindPoint } from './wind';
import type { Aircraft, AirCell, Fire, Ship } from './live-feeds';
import { dailyImageryTiles, imageryDay } from './daily-imagery';

export const SNAPSHOT_FORMAT = 1;

/** What a recorded layer says about itself: the credit's words, tier and kind of its source, when it was read (null = nothing came). */
export interface SnapshotLayer { source: string; licence: string; tier: Tier; kind: string; readAt: string | null }

export interface LiveSnapshot {
  format: typeof SNAPSHOT_FORMAT;
  /** The snapshot's name (the story's `fx.liveSnapshot`). */
  name: string;
  /** The moment the clip shows (ISO, UTC): the clock of the satellites and of the imagery day. */
  at: string;
  recordedAt: string;
  profile: Profile;
  /** Set on synthetic fixtures: says in words that the numbers are not a reading. */
  testData?: string;
  layers: Partial<Record<GlobeLayerId, SnapshotLayer>>;
  imagery?: { day: string; tiles: string };
  data: GlobalFixture;
}

const WORLD: GlobeView = { bbox: [-180, -90, 180, 90] };
/** The layers a clip can record (the two tile layers are a date and a template, not points). */
export const RECORDABLE: GlobeLayerId[] = GLOBE_LAYERS.map((l) => l.id).filter((id) => id !== 'night-lights');

export type Read = (id: LiveId, at: Date | null) => Promise<Snapshot<unknown> | null>;
export interface RecordOpts { name: string; profile: Profile; now?: () => Date; read?: Read; sources?: LiveSource[] }

/**
 * Records the layers asked for at a moment: `at` null = now (live reads), a past moment = what the layers know of it
 * (those without a past record nothing, honestly). Only layers the profile may show are read; a layer that did not
 * answer is recorded with a null read time and no points. Reads go through the sources' own contract, never around it.
 */
export async function recordLive(layers: ReadonlySet<GlobeLayerId>, at: Date | null, o: RecordOpts): Promise<LiveSnapshot> {
  const now = (o.now ?? (() => new Date()))();
  const clock = at ?? now;
  const sources = o.sources;
  const src = (id: LiveId) => sources?.find((s) => s.id === id) ?? liveSource(id);
  const read: Read = o.read ?? (async (id, when) => src(id)?.read?.(WORLD, when) ?? null);
  const allowed = layersFor(o.profile, sources).filter((l) => layers.has(l.id) && RECORDABLE.includes(l.id));
  const meta: LiveSnapshot['layers'] = {};
  const got: Partial<Record<LiveId, Snapshot<unknown> | null>> = {};
  for (const l of allowed) {
    const s = src(l.source)!;
    // aircraft, fires, air, ships and wind know no past: with a past moment they are not read and record nothing
    if (l.id !== 'daily-imagery') got[l.source] = l.past === 'none' && at ? null : await read(l.source, at);
    meta[l.id] = { source: s.credit.text, licence: s.credit.licence, tier: s.tier, kind: s.kind, readAt: got[l.source]?.readAt.toISOString() ?? (l.id === 'daily-imagery' ? now.toISOString() : null) };
  }
  const items = <T>(id: LiveId): T[] => ((got[id]?.items ?? []) as T[]);
  const sats = got.satellites as Snapshot<SatElements> | null | undefined;
  const readAt: GlobeData['readAt'] = {};
  for (const l of allowed) if (l.id !== 'daily-imagery') readAt[l.source] = got[l.source]?.readAt ?? null;
  const day = imageryDay(at, now);
  const data = recordGlobal({
    quakes: items<Quake>('quakes'), sats: [], wind: items<WindPoint>('wind'), aircraft: items<Aircraft>('aircraft'), fires: items<Fire>('fires'), air: items<AirCell>('air'), ships: items<Ship>('ships'),
    readAt, clock, imageryDay: day,
  }, sats ? recordSatellites(sats, clock) : null);
  return { format: SNAPSHOT_FORMAT, name: o.name, at: clock.toISOString(), recordedAt: now.toISOString(), profile: o.profile, layers: meta,
    ...(meta['daily-imagery'] ? { imagery: { day, tiles: dailyImageryTiles(day) } } : {}), data };
}

/** A snapshot read back from JSON: null unless it is whole (a half file is "no data", not a guess). */
export function parseSnapshot(raw: unknown): LiveSnapshot | null {
  const s = raw as Partial<LiveSnapshot> | null;
  if (!s || typeof s !== 'object' || s.format !== SNAPSHOT_FORMAT || typeof s.name !== 'string' || typeof s.at !== 'string' || !Number.isFinite(Date.parse(s.at))) return null;
  if (!s.layers || typeof s.layers !== 'object' || !s.data || typeof s.data !== 'object' || typeof s.data.clock !== 'string') return null;
  return s as LiveSnapshot;
}

/** The layers a snapshot holds that a profile may show: the commercial profile never plays a layer of tier B or D, even from a public recording. */
export function snapshotLayers(snap: LiveSnapshot, profile: Profile): Set<GlobeLayerId> {
  const ok = new Set(layersFor(profile).map((l) => l.id));
  return new Set((Object.keys(snap.layers) as GlobeLayerId[]).filter((id) => ok.has(id) && (id !== 'daily-imagery' || !!snap.imagery)));
}

/** The data of the globe from a snapshot at a clock: pure, no call, the same features for the same t. A layer the profile may not show is empty. */
export function playLive(snap: LiveSnapshot, profile: Profile, when: Date = new Date(snap.at), zoom = 0): GlobeData {
  const on = snapshotLayers(snap, profile);
  const f = snap.data;
  const has = (id: GlobeLayerId) => on.has(id);
  const readAt = Object.fromEntries(Object.entries(f.readAt).filter(([k]) => has(k as GlobeLayerId)).map(([k, v]) => [k, v ? new Date(v) : null])) as GlobeData['readAt'];
  return {
    quakes: has('quakes') ? f.quakes : [], sats: has('satellites') && f.satellites ? playSatellites(f.satellites, when, zoom) : [], wind: has('wind') ? f.wind : [],
    aircraft: has('aircraft') ? f.aircraft ?? [] : [], fires: has('fires') ? f.fires ?? [] : [], air: has('air') ? f.air ?? [] : [], ships: has('ships') ? f.ships ?? [] : [],
    clock: when, imageryDay: snap.imagery?.day ?? f.imageryDay, readAt,
  };
}

/** The snapshot a story names: its steps' `fx.liveSnapshot` (the first one). */
export function liveSnapshotName(story: { steps?: { fx?: Record<string, unknown> }[] } | undefined | null): string | null {
  for (const s of story?.steps ?? []) { const n = s.fx?.liveSnapshot; if (typeof n === 'string' && /^[a-z0-9][a-z0-9-]*$/.test(n)) return n; }
  return null;
}

/** The snapshots are files of the repo (stories/snapshots/<name>.json), loaded from the app's own bundle: never the network of a live service. */
export type SnapshotLoader = (name: string) => Promise<unknown | null>;
export async function loadSnapshot(name: string | null, loader: SnapshotLoader): Promise<LiveSnapshot | null> {
  if (!name) return null;
  try { return parseSnapshot(await loader(name)); } catch { return null; }
}

/** The one-line honest state of a clip's live layers: what the snapshot is, or that there is none. */
export function snapshotNote(snap: LiveSnapshot | null, name: string | null): string {
  if (!name) return '';
  if (!snap) return `Live layers: no data (the recorded snapshot "${name}" is missing)`;
  return `Live layers: recorded ${snap.at.slice(0, 16).replace('T', ' ')} UTC${snap.testData ? ' (test data)' : ''}`;
}

/** The state of a clip's snapshot file the page shows on `<html data-live-snapshot>`: none named, still loading, read, or missing / unreadable. */
export type SnapshotState = 'none' | 'loading' | 'ready' | 'missing';
export function snapshotState(name: string | null, file: { name: string; snapshot: LiveSnapshot | null } | null): SnapshotState {
  if (!name) return 'none';
  if (!file || file.name !== name) return 'loading';
  return file.snapshot ? 'ready' : 'missing';
}

/**
 * Whether an automatic export may start (F6 open point, spec 6.6): the map has drawn its view AND a named snapshot has
 * settled (read, or known missing = "no data") at least one check before this one, so the frame 0 already has the
 * recorded layers on the map; a story without a snapshot starts as before. Pure, for the export's 500 ms ticks.
 */
export function exportMayStart(mapIdle: string | undefined, state: string | undefined, settledBefore: boolean): boolean {
  if (mapIdle !== '1') return false;
  if (!state || state === 'none') return true;
  if (state === 'loading') return false;
  return settledBefore;
}
