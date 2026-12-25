// @od/story-scene/reading-clock): a step read from its start to its end is the step's clip from its first second to its
// last, so the bloom, the ribbon, a rise and the card's chart that follows them move with the scroll, forward and back.
// A step reached without the scroll (a dot, a key, a link) gives the effects back their own clocks until the next scroll;
// leaving the story or opening Video does too (the clip then sets them on its own clock). Loaded on the first scroll.
import { useCallback, useEffect, useRef } from 'react';
import type { Manifest } from '@orizont3d/data/manifest';
import type { Story } from '../core/stories';
import type { Lang } from '../core/types';
import type { ReadingClock } from '@od/story-scene/reading-clock';

type Mod = typeof import('@od/story-scene/reading-clock');
let loading: Promise<Mod> | null = null;
const load = () => (loading ??= import('@od/story-scene/reading-clock'));

export function useReadingClock(story: Story, lang: Lang, manifest: Manifest | null, reduced: boolean, on: boolean, step: number) {
  const clock = useRef<{ key: string; c: ReadingClock } | null>(null);
  const scrolled = useRef(-1);
  const key = `${story.id}|${lang}|${manifest ? 1 : 0}|${reduced ? 1 : 0}`;
  const clear = useCallback(() => { scrolled.current = -1; clock.current?.c.clear(); }, []);
  /** The page's scroll: `progress` in steps, `at` the card closest to the middle. */
  const onScroll = useCallback((progress: number, at: number) => {
    if (!on) return;
    scrolled.current = at;
    void load().then((m) => {
      if (!clock.current || clock.current.key !== key) { clock.current?.c.clear(); clock.current = { key, c: m.readingClock(story, lang, manifest, reduced) }; }
      if (scrolled.current === at) clock.current.c.at(at, m.readingShare(progress, at));
    });
  }, [on, key, story, lang, manifest, reduced]);
  // a step reached without the scroll, or Video opened: the effects on their own clocks again
  useEffect(() => { if (!on || step !== scrolled.current) clear(); }, [on, step, clear]);
  useEffect(() => clear, [key, clear]);
  return onScroll;
}
