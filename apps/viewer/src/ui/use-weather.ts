// The real weather at the clock's hour: the temperature beside the clock and the weather card in frame. The
// place's Open-Meteo snapshot (clouds.json) and its reader load only when one of them is on.
import { useEffect, useState } from 'react';
import { dataUrl } from '@orizont3d/data/data';
import type { CloudSnapshot } from '../core/real-clouds';
import type { WeatherCard } from '../core/weather-card';

const snapshots = new Map<string, Promise<CloudSnapshot | null>>();
/** The place's snapshot, fetched once; a failed fetch (offline, 404) is not kept, so the next hour asks again. */
export function loadWeatherSnapshot(placeId: string): Promise<CloudSnapshot | null> {
  if (!snapshots.has(placeId)) {
    const p = fetch(dataUrl(`data/${placeId}/clouds.json`)).then((r) => (r.ok ? r.json() as Promise<CloudSnapshot> : null)).catch(() => null);
    snapshots.set(placeId, p);
    void p.then((s) => { if (!s && snapshots.get(placeId) === p) snapshots.delete(placeId); });
  }
  return snapshots.get(placeId)!;
}

/** Degrees C at the clock's hour, or null (off, no clock, no snapshot, no value). */
export function useTemperature(placeId: string, t: string | undefined, enabled: boolean): number | null {
  const [value, setValue] = useState<{ key: string; c: number | null } | null>(null);
  const key = `${placeId}|${t ?? ''}`;
  useEffect(() => {
    if (!enabled || !t) return;
    let alive = true;
    void Promise.all([loadWeatherSnapshot(placeId), import('../core/real-clouds')]).then(([snap, rc]) => { if (alive) setValue({ key, c: rc.temperatureAt(snap, t) }); });
    return () => { alive = false; };
  }, [placeId, t, enabled, key]);
  return enabled && value?.key === key ? value.c : null;
}

/** The card at local time `t` (whole hours matter): 'loading' until the snapshot answers, then the card or null
 *  (no data: null over wrong, never an old value without its hour). */
export function useWeatherCard(placeId: string, t: string, extractedLocal: string | undefined, enabled: boolean): WeatherCard | null | 'loading' {
  const [value, setValue] = useState<{ key: string; card: WeatherCard | null } | null>(null);
  const key = `${placeId}|${t.slice(0, 13)}|${extractedLocal ?? ''}`;
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void Promise.all([loadWeatherSnapshot(placeId), import('../core/weather-card')]).then(([snap, wc]) => { if (alive) setValue({ key, card: wc.weatherCard(snap, t, extractedLocal) }); });
    return () => { alive = false; };
    // t matters only by its hour (in the key).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeId, enabled, key]);
  if (!enabled) return null;
  return value?.key === key ? value.card : 'loading';
}
