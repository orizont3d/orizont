// Nothing when the story has no decision in the current language. A real button (aria-expanded, aria-controls), the
// text in a named region; nothing moves, so reduced motion changes nothing.
import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { decisionOf, type DecisionTable } from '../core/story-decisions';
import type { Lang } from '../core/types';
import { catalogPair } from '../i18n';

const T = catalogPair('playStory');

export function WhyThisMap({ storyId, lang, table }: { storyId: string; lang: Lang; table?: DecisionTable }) {
  const [open, setOpen] = useState(false);
  const id = useId(), panel = `${id}-why`;
  const text = decisionOf(storyId, lang, table);
  if (!text) return null;
  const t = T[lang];
  return (
    <div className="why-map">
      <button type="button" className="text-button why-map-toggle" aria-expanded={open} aria-controls={panel} onClick={() => setOpen((v) => !v)}>
        {t.why} <ChevronDown size={12} strokeWidth={1.5} aria-hidden="true" className={open ? 'is-open' : undefined} />
      </button>
      {/* a div with role region, not a <section>: the reader's sections are its steps (tests/play-story-stand-in.test.ts) */}
      <div id={panel} role="region" className="why-map-text" aria-label={t.whyRegion} hidden={!open}>
        <p>{text}</p>
      </div>
    </div>
  );
}
