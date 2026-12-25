// A story read by scrolling, over the story-blocks sidecar (ui/story-blocks/Blocks.tsx SidecarView, reused as is).
// The panels scroll with the page (no scroll-jacking); the panel the observer sees most of chooses the step, and the
// step drives the app's own map through the host's `onStep` (the same path as Play's step buttons: camera, layers,
// clock). The sidecar's map column stays empty and see-through: the real map is behind it.
import { useCallback, useEffect, useRef } from 'react';
import type { Story } from '../core/stories';
import type { Lang } from '../core/types';
import { scrollBlockOf } from '../core/story-blocks-flag';
import { SidecarView, type MapRequest } from './story-blocks/Blocks';

interface Props {
  story: Story;
  lang: Lang;
  /** The step the host shows now (the first panel does not move the map again). */
  step: number;
  reducedMotion: boolean;
  /** The host's step driver (use-story-playback moveTo). */
  onStep: (i: number) => void;
}

const CSS = `.scroll-blocks{position:fixed;inset:0;overflow-y:auto;pointer-events:none;z-index:5}
.scroll-blocks ol{pointer-events:auto}
.scroll-blocks li{background:var(--panel-bg,#ffffff);color:var(--panel-fg,#14171a);margin:0 0 40vh;border-radius:8px}
.scroll-blocks li:first-child{margin-top:12vh}`;

function StepDriver({ step, onApply }: { step: number | undefined; onApply: (i: number) => void }) {
  useEffect(() => { if (step !== undefined) onApply(step); }, [step, onApply]);
  return null;
}

export function ScrollBlocksStory({ story, lang, step, reducedMotion, onStep }: Props) {
  const shown = useRef(step);
  const drive = useRef(onStep);
  useEffect(() => { drive.current = onStep; });
  const onApply = useCallback((i: number) => { if (i === shown.current) return; shown.current = i; drive.current(i); }, []);
  const renderMap = (m: MapRequest) => <StepDriver step={m.step} onApply={onApply} />;
  return (
    <div className="scroll-blocks" role="region" aria-label={story.title[lang]}>
      <style>{CSS}</style>
      <SidecarView block={scrollBlockOf(story)} story={story} lang={lang} renderMap={renderMap} reducedMotion={reducedMotion} />
    </div>
  );
}
