import { type CloudSnapshot } from '../../core/real-clouds';
import { type Place, type Theme } from '../../core/types';
import { dataUrl as sourceUrl } from '@orizont3d/data/data';
import { fxOf } from '../../core/fx';

import { withSky } from '../../core/clouds';

/** The places' cloud snapshots (clouds.json), loaded once; null where a place has none. */
export const cloudSnapshots = new Map<string, CloudSnapshot | null>();
export let realClouds: typeof import('../../core/real-clouds') | null = null;
/** The real weather's say on fog and overcast at the clock's hour (points 198, 205): null where the snapshot is silent. */
export async function realWeatherFlags(place: Place, t?: string): Promise<{ fog: boolean | null; overcast: boolean | null }> {
  const snap = await loadCloudSnapshot(place);
  return { fog: realClouds?.fogAt(snap, t) ?? null, overcast: realClouds?.overcastAt(snap, t) ?? null };
}

export async function loadCloudSnapshot(place: Place): Promise<CloudSnapshot | null> {
  realClouds ??= await import('../../core/real-clouds');
  if (!cloudSnapshots.has(place.id)) {
    const snap = await fetch(sourceUrl(`data/${place.id}/clouds.json`)).then((r) => (r.ok ? r.json() as Promise<CloudSnapshot> : null)).catch(() => null);
    cloudSnapshots.set(place.id, snap);
  }
  return cloudSnapshots.get(place.id) ?? null;
}

/** The clouds' look at the clock's hour: the theme's, with the real coverage, deck and wind when fx.clouds.source is
 *  'real' and the place's snapshot has that hour (loaded beforehand by setClouds, so this stays synchronous). */
export function cloudLookAt(theme: Theme, place: Place, t?: string) {
  // A named sky (fx.clouds.sky) fills the amounts the theme or step did not write themselves
  const own = new Set(Object.keys(((theme.fx as { clouds?: Record<string, unknown> } | undefined)?.clouds) ?? {}));
  const look = withSky(fxOf(theme).clouds, own);
  if (look.source !== 'real' && look.source !== 'auto') return look;
  const real = realClouds?.cloudsAt(cloudSnapshots.get(place.id), t);
  return real ? { ...look, coverage: real.coverage, altitude: real.altitude, drift: real.drift, wind: real.wind } : look;
}

/** Whether the clouds drawn now come from the place's snapshot (for the sources' honesty line). */
export function cloudsFromData(theme: Theme, place: Place, t?: string): boolean {
  const src = fxOf(theme).clouds.source;
  return (src === 'real' || src === 'auto') && !!realClouds?.cloudsAt(cloudSnapshots.get(place.id), t);
}
