// The stories of the place as a list to read and play: title, what it asks, how long it is. A story is a JSON file
// (`stories/*.json`); this list is the reading entry of the public viewer. Its steps and length are the reader's: the
// steps the Video plays and the checked ones (@orizont3d/maplibre-story/layout/story-settings.js), as the story page shows.
import { storySeconds, clockLength } from '../core/story-length';
import type { Story } from '../core/stories';
import type { Lang } from '../core/types';
import { shownSteps } from '@orizont3d/maplibre-story/layout/story-settings.js';

import { catalogPair } from '../i18n';
interface Props { stories: Story[]; lang: Lang; activeId?: string; onPlay: (s: Story) => void }

const T = catalogPair('storyList');

export function StoryList({ stories, lang, activeId, onPlay }: Props) {
  const t = T[lang];
  return (
    <section className="panel story-list" aria-labelledby="story-list-h">
      <h2 id="story-list-h" className="eyebrow">{t.heading}</h2>
      {stories.length === 0 ? <p>{t.none}</p> : (
        <ul>
          {stories.map((s) => ({ s, steps: shownSteps(s.id, s.steps).map((i) => s.steps[i]) })).map(({ s, steps }) => (
            <li key={s.id}>
              <button type="button" className="chip" aria-pressed={s.id === activeId} aria-describedby={`story-${s.id}-d`} onClick={() => onPlay(s)}>
                {s.title[lang] ?? s.title.en} <span aria-hidden="true">· {clockLength(storySeconds(steps))}</span>
              </button>
              <span id={`story-${s.id}-d`} className="story-ask">{s.objective?.[lang] ?? ''} ({steps.length} {t.steps}, {clockLength(storySeconds(steps))}) {t.play}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
