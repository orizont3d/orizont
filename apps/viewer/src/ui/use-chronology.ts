// A story whose steps light the sources' spans (`chart: "chronology.sheets"`, `chartFocus` the view or sheet in
// frame) gets the chronology series in its manifest under the `chronology` layer, built from the place's vedute
// and historic entries (core/chronology.ts); every other story's manifest as it is. The same object for the same
// manifest and story (the clip's charts are prepared once).
import { useMemo } from 'react';
import { CHRONOLOGY_LAYER, chronologySeries, chronologySpans } from '../core/chronology';
import type { Manifest } from '@orizont3d/data/manifest';
import type { Story } from '../core/stories';
import type { Place } from '../core/types';

export const wantsChronology = (story: Story | null | undefined) => !!story?.steps.some((st) => st.chart?.startsWith(`${CHRONOLOGY_LAYER}.`));
/** The ids the story's steps focus on (vedute or sheets), in the story's order, `today` left to the series. */
// The clip's chart counts the sources of the clip's own steps only.
export const chronologyIds = (story: Story) => [...new Set(story.steps.filter((st) => st.clip !== false).map((st) => st.chartFocus).filter((f): f is string => !!f && f !== 'today'))];

const made = new WeakMap<Manifest, WeakMap<Story, Manifest>>();
export function withChronology(manifest: Manifest, story: Story, place: Place): Manifest {
  let byStory = made.get(manifest);
  if (!byStory) { byStory = new WeakMap(); made.set(manifest, byStory); }
  let m = byStory.get(story);
  if (!m) {
    const year = Number((story.t ?? '').slice(0, 4)) || new Date().getFullYear();
    const spans = chronologySpans(place as never, chronologyIds(story), year);
    m = { ...manifest, [CHRONOLOGY_LAYER]: { source: 'the years written on the sheets and the engraving (place.json), today the clip\'s date', license: 'the sheets\' own', extracted: '', count: spans.length, stats: {}, series: [chronologySeries(spans)] } };
    byStory.set(story, m);
  }
  return m;
}

export function useChronology(story: Story | null | undefined, place: Place, manifest: Manifest | null): Manifest | null {
  return useMemo(() => (story && manifest && wantsChronology(story) ? withChronology(manifest, story, place) : manifest), [story, place, manifest]);
}
