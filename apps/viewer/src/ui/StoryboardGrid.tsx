// The storyboard of the active story in the panel, a grid of its steps; also the accessible list of the steps with
// their length and view. Each cell opens the story at that step.
import { storyboardCells } from '../core/storyboard-grid';
import { clockLength } from '../core/story-length';
import type { Story } from '../core/stories';
import type { Lang } from '../core/types';

import { catalogPair } from '../i18n';
const T = catalogPair('storyboardGrid');

export function StoryboardGrid({ story, lang, stills = {}, current }: { story: Story; lang: Lang; stills?: Record<string, string>; current?: number }) {
  const t = T[lang];
  return (
    <ol className="storyboard" aria-label={t.label}>
      {storyboardCells(story, lang, stills).map((c) => (
        <li key={c.n} className={current === c.n - 1 ? 'is-current' : undefined}>
          <a href={c.href} aria-current={current === c.n - 1 ? 'step' : undefined}>
            {c.still ? <img src={c.still} alt="" width={160} height={90} loading="lazy" /> : <span className="storyboard-blank" aria-hidden="true" />}
            <span className="mono storyboard-n">{String(c.n).padStart(2, '0')}</span>
            <strong>{c.name}</strong>
            <small className="mono">{clockLength(c.seconds)} · {c.view === 'globe' ? t.globe : c.view}{c.view === '3D' ? ` · ${t.tilt} ${c.pitch}°` : ''}</small>
          </a>
        </li>
      ))}
    </ol>
  );
}
