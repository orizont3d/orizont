// The data of the global view (F3): the layers the user switched on are read through the live-source contract (null =
// no data, nothing shown), the satellites' positions are propagated from the elements at a clock that ticks (every 5 s;
// every 60 s with reduced motion, so they move in rare jumps). A fixture (an export) replaces every read: no call at all.
import { useEffect, useMemo, useState } from 'react';
import { readLive, liveSource, type LiveSource } from '../core/live-source';
import { LIVE_PROXY_URL, satPositions, playSatellites, type SatElements, type SatPos } from '../core/live-satellites';
import { imageryDay } from '../core/daily-imagery';
import type { WindPoint } from '../core/wind';
import type { Aircraft, AirCell, Fire, Ship } from '../core/live-feeds';
import type { GlobeData, GlobeLayerId, GlobalFixture } from '../core/global-layers';
import type { Quake } from '../core/quakes';
import { liveState, onLive, liveVersion, type LiveId } from '../core/live-status';
import { useSyncExternalStore } from 'react';

const WORLD = { bbox: [-180, -90, 180, 90] as [number, number, number, number] };
/** The same empty list each time (the start globe redraws its points only when the list changes). */
const NO_QUAKES: Quake[] = [];
export const tickMs = (reducedMotion: boolean) => (reducedMotion ? 60000 : 5000);

/** The rounded clock, so a tick changes it at most once per period. */
export const tickClock = (now: number, reducedMotion: boolean): Date => new Date(Math.floor(now / tickMs(reducedMotion)) * tickMs(reducedMotion));

/** One layer's feed: read when the layer is on (and no past moment is chosen), re-read at the source's own minimum; null = no data. */
function useFeed<T>(id: LiveId, want: boolean): { items: T[]; readAt: Date } | null {
  const [feed, setFeed] = useState<{ items: T[]; readAt: Date } | null>(null);
  useEffect(() => {
    if (!want) { setFeed(null); return; }
    const src = liveSource(id) as LiveSource<T>;
    let stale = false;
    const go = () => { void readLive(src, WORLD, null).then((s) => { if (!stale) setFeed(s ? { items: s.items, readAt: s.readAt } : null); }); };
    go();
    const t = setInterval(go, src.refreshSeconds * 1000);
    return () => { stale = true; clearInterval(t); };
  }, [id, want]);
  return feed;
}

export function useGlobalData(o: { on: ReadonlySet<GlobeLayerId>; active: boolean; when: Date | null; quakes: Quake[]; reducedMotion: boolean; fixture?: GlobalFixture | null; locked?: boolean }): GlobeData {
  // locked = a clip that names a recorded snapshot: with or without the file, nothing is read live (F6).
  const { on, active, when, quakes, reducedMotion, fixture, locked } = o;
  const [els, setEls] = useState<{ items: SatElements[]; readAt: Date } | null>(null);
  const [wind, setWind] = useState<{ items: WindPoint[]; readAt: Date } | null>(null);
  const [tick, setTick] = useState(() => tickClock(Date.now(), reducedMotion));
  const wantSats = active && !fixture && !locked && on.has('satellites');
  const wantWind = active && !fixture && !locked && on.has('wind');
  // The F4 layers know no past: with a past moment chosen they are not read at all (the panel says so).
  const live = (id: GlobeLayerId) => active && !fixture && !locked && !when && on.has(id);
  const aircraft = useFeed<Aircraft>('aircraft', live('aircraft'));
  const fires = useFeed<Fire>('fires', live('fires'));
  const air = useFeed<AirCell>('air', live('air'));
  const ships = useFeed<Ship>('ships', live('ships'));
  useEffect(() => {
    if (!wantSats) { setEls(null); return; }
    let stale = false;
    readLive(liveSource('satellites') as LiveSource<SatElements>, WORLD, when).then((s) => { if (!stale) setEls(s ? { items: s.items, readAt: s.readAt } : null); });
    return () => { stale = true; };
  }, [wantSats, when]);
  useEffect(() => {
    if (!wantWind) { setWind(null); return; }
    let stale = false;
    readLive(liveSource('wind') as LiveSource<WindPoint>, WORLD, when).then((s) => { if (!stale) setWind(s ? { items: s.items, readAt: s.readAt } : null); });
    return () => { stale = true; };
  }, [wantWind, when]);
  useEffect(() => {
    if (!wantSats || when) return; // a chosen moment is fixed: no ticking
    const id = setInterval(() => setTick(tickClock(Date.now(), reducedMotion)), tickMs(reducedMotion));
    return () => clearInterval(id);
  }, [wantSats, when, reducedMotion]);
  useSyncExternalStore(onLive, liveVersion);
  const clock = fixture ? new Date(fixture.clock) : locked ? new Date(0) : when ?? tick;
  return useMemo<GlobeData>(() => {
    if (locked && !fixture) return { quakes: [], sats: [], wind: [], aircraft: [], fires: [], air: [], ships: [], clock, imageryDay: '', readAt: {} };
    if (fixture) {
      return { quakes: fixture.quakes, sats: fixture.satellites ? playSatellites(fixture.satellites, clock) : [], wind: fixture.wind, aircraft: fixture.aircraft ?? [], fires: fixture.fires ?? [], air: fixture.air ?? [], ships: fixture.ships ?? [], clock, imageryDay: fixture.imageryDay,
        readAt: Object.fromEntries(Object.entries(fixture.readAt).map(([k, v]) => [k, v ? new Date(v) : null])) as GlobeData['readAt'] };
    }
    const sats: SatPos[] = els ? satPositions(els.items, clock) : [];
    return { quakes, sats, wind: wind?.items ?? [], aircraft: aircraft?.items ?? [], fires: fires?.items ?? [], air: air?.items ?? [], ships: ships?.items ?? [], clock, imageryDay: imageryDay(when, clock),
      readAt: { satellites: els?.readAt ?? null, wind: wind?.readAt ?? null, aircraft: aircraft?.readAt ?? null, fires: fires?.readAt ?? null, air: air?.readAt ?? null, ships: ships?.readAt ?? null, quakes: liveState('quakes').ok ?? null } as GlobeData['readAt'] };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fixture, locked, els, wind, aircraft, fires, air, ships, clock.getTime(), quakes, when]);
}

export const stateOf = (id: LiveId) => liveState(id);

import { useCallback } from 'react';
import { playLive, snapshotLayers, type LiveSnapshot } from '../core/live-snapshot';
import { GLOBE_LAYERS, attributionLines, initialLayers, layerRows, sliderFromWhen, tableRows, toggled, whenFromSlider } from '../core/global-layers';
import { PROFILE } from '../core/profile';
import { globalViewActive } from '../core/global-entry';

/** Everything App needs for the global view in one place: nothing is read or drawn unless it is asked for on the
 *  start globe, and never in an export. */
export function useGlobalView(o: { wanted?: boolean; home: boolean; when: Date | null; whenText: string | undefined; quakes: Quake[]; reducedMotion: boolean; lang: 'ro' | 'en'; onWhen: (w: string | undefined) => void;
  /** F6: the story open names a recorded snapshot (`fx.liveSnapshot`): its name and the file, null while loading or when it is missing. */
  clip?: { name: string; snapshot: LiveSnapshot | null } }) {
  const enabled = globalViewActive(o.wanted, window.location.search);
  const panelShown = enabled && o.home && !o.clip;
  const active = panelShown || !!o.clip;
  const [chosen, setOn] = useState(() => initialLayers(PROFILE));
  // A clip plays exactly the layers its snapshot holds (and the profile allows); none when the file is missing.
  const on = useMemo(() => (o.clip ? (o.clip.snapshot ? snapshotLayers(o.clip.snapshot, PROFILE) : new Set<GlobeLayerId>()) : chosen), [o.clip, chosen]);
  const base = useGlobalData({ on, active, when: o.when, quakes: o.quakes, reducedMotion: o.reducedMotion, locked: !!o.clip });
  const played = useMemo(() => (o.clip?.snapshot ? playLive(o.clip.snapshot, PROFILE) : null), [o.clip]);
  const data = played ?? base;
  const states = Object.fromEntries(GLOBE_LAYERS.map((l) => [l.source, liveState(l.source)]));
  const now = data.clock;
  const rows = layerRows(PROFILE, on, !!o.when, states, now, o.lang, undefined, !LIVE_PROXY_URL);
  const onToggle = useCallback((id: GlobeLayerId) => setOn((s) => toggled(s, id)), []);
  return {
    active,
    panelShown,
    /** The earthquakes the globe draws: with the panel, only while that layer is on. */
    quakes: o.clip ? data.quakes : enabled && !on.has('quakes') ? NO_QUAKES : o.quakes,
    draw: active ? { on, imageryDay: data.imageryDay, sats: data.sats, wind: data.wind, aircraft: data.aircraft, fires: data.fires, air: data.air, ships: data.ships, reducedMotion: o.reducedMotion } : undefined,
    attribution: attributionLines(on, PROFILE),
    panel: { lang: o.lang, profile: PROFILE, rows, table: tableRows(PROFILE, on, data, o.lang), now, slider: sliderFromWhen(o.whenText, now), onSlider: (v: number) => o.onWhen(whenFromSlider(v, new Date())), onToggle },
  };
}
