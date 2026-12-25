import { useEffect, useMemo, useState } from 'react';
import { clipMoment } from '../core/clip-moment';
import { places } from '../core/config';
import { openedFromStoryLink } from '../core/initial-state';
import { dataGate } from '../core/licence-gate';
import { licencePreview } from '../core/load-content';
import { storyById, type Story } from '../core/stories';
import { setStoryFlags } from '../core/story-flags';
import { bloomSeriesOf, setTreeSeries } from '../core/tree-order';
import type { AppState, Place } from '../core/types';
import { useManifest } from '@orizont3d/data/manifest';
import type { PlayState } from '../ui/PlayStory';
import { useChronology } from '../ui/use-chronology';
import { useSightSeries } from '../ui/use-sight-series';

/** The open story as it plays here: the written story gated by the data the place has, cut for a platform when the
 *  link asks (`play=x`), with the manifest its steps read their figures from, and where the tour stands (`play`). */
export function useOpenStory(state: AppState, place: Place, manifestPlace: Place | null = place) {
  // Stories: Explore shows the day's view; Play walks through its steps (the same tour as the video). The steps that
  // stand on data the place does not have yet (`needs: ["data:<layer>"]`) play their fallback (core/licence-gate.ts
  // dataGate).
  const writtenStory = storyById(state.story), placeManifest = useManifest(manifestPlace);
  // The story's own `flags` on while it is open, set here as the app renders, so they are in before the map applies a
  // step (its effects run after this render). Idempotent.
  setStoryFlags(writtenStory?.flags);
  const baseStory = useMemo(() => (writtenStory ? dataGate(writtenStory, placeManifest, licencePreview()) : writtenStory), [writtenStory, placeManifest]);
  const [playCut] = useState(() => { const c = new URLSearchParams(window.location.search).get('play'); return c === 'x' || c === 'tiktok' || c === 'linkedin' || c === 'instagram' ? (c as 'x' | 'tiktok' | 'linkedin' | 'instagram') : null; });
  const [playPitch] = useState(() => new URLSearchParams(window.location.search).get('play') === 'pitch');
  const [cutView, setCutView] = useState<Story | null>(null);
  const story = (playCut || playPitch) && cutView && cutView.id === baseStory?.id ? cutView : baseStory;
  // Read before the link is rewritten: a still of the clip (`clipAt=`) keeps the preview's controls out of its frame.
  const [stillLink] = useState(() => window.location.search);
  const still = stillLink.includes('clipAt=');
  const coverParam = new URLSearchParams(stillLink).get('cover');
  // `cover=bare`, the cover's moment with the map alone (the story's thumbnail).
  const coverStill: boolean | 'bare' = still && (coverParam === 'bare' ? 'bare' : coverParam === '1');
  const [play, setPlay] = useState<PlayState | null>(() => {
    if (!story) return null;
    if (state.mode === 'scroll' || state.mode === 'slides' || state.step !== undefined) return { step: Math.min(state.step ?? 0, story.steps.length - 1), paused: true };
    // `clipAt=` opens the clip held at that moment (a still of its frame: the covers, the first frame's check).
    const moment = clipMoment(stillLink, story.steps);
    if (moment && openedFromStoryLink()) return { step: moment.step, paused: false, held: true, into: moment.into };
    return openedFromStoryLink() && !new URLSearchParams(window.location.search).get('export') && !new URLSearchParams(window.location.search).get('cut') ? { step: 0, paused: false } : null;
  });
  // The cut, once made, restarts the tour on its first step.
  useEffect(() => {
    if ((!playCut && !playPitch) || !baseStory) return;
    let gone = false;
    void import('../core/video-timeline').then((m) => { if (!gone) { setCutView(playCut ? m.cutFor(baseStory, playCut) : m.pitchCut(baseStory) ?? baseStory); setPlay((p) => p && { step: 0, paused: p.paused }); } });
    return () => { gone = true; };
  }, [playCut, playPitch, baseStory]);
  // The computed sections a story's steps chart (`sight.<probe>`), added once computed. A step on another place than
  // its story's reads the story's own manifest for the keys its place lacks (the place's own keys first), so a tour
  // across places keeps its figures. Same in the export (ui/VideoExport.tsx reads the story's place).
  const ownManifest = placeManifest, homeManifest = useManifest(story?.place && places[story.place] ? places[story.place] : manifestPlace);
  const stepManifest = useMemo(() => (ownManifest && homeManifest && homeManifest !== ownManifest ? { ...homeManifest, ...ownManifest } : ownManifest), [ownManifest, homeManifest]);
  const manifest = useChronology(story, place, useSightSeries(story, place, stepManifest));
  // The bloom of the trees on the pace of the yearly series, to the extract's count (core/tree-bloom.ts).
  useEffect(() => setTreeSeries(bloomSeriesOf(manifest?.trees)), [manifest]);
  return { placeManifest, baseStory, playCut, playPitch, story, manifest, still, coverStill, play, setPlay };
}
