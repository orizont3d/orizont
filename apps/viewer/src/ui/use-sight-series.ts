// A story whose step charts a computed section (`chart: "sight.<probe>"`) gets it in its manifest, under the `sight`
// layer, once computed (core/sight-profile.ts, the map's own line of sight); every other story's manifest as it is.
// The clip's charts (Play, the export) and the step cards read it like any series.
import { useEffect, useState } from 'react';
import type { Manifest } from '@orizont3d/data/manifest';
import type { Story } from '../core/stories';
import type { Place } from '../core/types';

const SIGHT = 'sight';
export const sightProbes = (story: Story | null | undefined) => [...new Set((story?.steps ?? []).map((st) => st.chart).filter((c): c is string => !!c && c.startsWith(`${SIGHT}.`)).map((c) => c.slice(SIGHT.length + 1)))];
/** Every
 *  probe a step's own line of sight names (`fx.sightLine.probe`, enabled), charted or not, so the story's load computes
 *  them all and the step's entry finds its line ready (core/sight-profile.ts computeSight: one promise per probe). */
export const sightLineProbes = (story: Story | null | undefined) => [...new Set((story?.steps ?? []).map((st) => (st.fx?.sightLine as { enabled?: boolean; probe?: string } | undefined)).filter((l) => l?.enabled !== false && !!l?.probe).map((l) => l!.probe!))];

type SeriesList = NonNullable<Manifest[string]['series']>;
const made = new WeakMap<Manifest, WeakMap<SeriesList, Manifest>>();
/** The manifest with the computed sections, the SAME object for the same
 *  manifest and the same list (what depends on the manifest, the clip's cards, charts and end card, is not prepared again
 *  at every render of the app). */
export function withSight(manifest: Manifest, list: SeriesList): Manifest {
  let byList = made.get(manifest);
  if (!byList) { byList = new WeakMap(); made.set(manifest, byList); }
  let m = byList.get(list);
  if (!m) { m = { ...manifest, [SIGHT]: { source: 'Terrain Tiles (AWS Open Data), bare ground; the line of sight as the pipeline computes it', license: 'open data, attribution', extracted: '', count: list.length, stats: {}, series: list } }; byList.set(list, m); }
  return m;
}

export function useSightSeries(story: Story | null | undefined, place: Place, manifest: Manifest | null): Manifest | null {
  const probes = sightProbes(story).join(), lines = sightLineProbes(story).filter((p) => !sightProbes(story).includes(p)).join();
  const [series, setSeries] = useState<{ key: string; list: NonNullable<Manifest[string]['series']> } | null>(null);
  const key = `${place.id}|${probes}`;
  useEffect(() => {
    if (!probes && !lines) return;
    let gone = false;
    void import('../core/sight-profile').then(async (x) => {
      // The lines without a chart: computed now, read later by the map's line (nothing of theirs in the manifest).
      for (const p of lines ? lines.split(',') : []) void x.computeSight(place, p);
      if (!probes) return;
      const list = (await Promise.all(probes.split(',').map(async (p) => { const s = await x.computeSight(place, p); return s ? x.sightSeries(p, s) : null; }))).filter((s): s is NonNullable<typeof s> => !!s);
      if (!gone) setSeries({ key, list });
    });
    return () => { gone = true; };
  }, [key, probes, lines, place]);
  const ready = !!manifest && !!probes && series?.key === key && !!series.list.length;
  return ready && manifest && series ? withSight(manifest, series.list) : manifest;
}
