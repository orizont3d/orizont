// The dividing line as a slider in the app, over the map while the split
// view shows (Play, paused or not). A native range input (APG slider: arrows by 1 %, Page Up / Down by 10 %, Home /
// End; its value said as "Our estimate 50 % / Official 50 %"), drawn as a thin handle on the line; moving it holds the
// line there (the clip's clock no longer moves it) until the split view ends. The export never shows it: the frame
// draws its own line (ui/sound-legend-draw.ts).
import { useEffect, useState } from 'react';
import type { Lang } from '../core/types';
import { setSplitHand, soundNow, splitShown, watchSplit } from '../core/sound-clip';
import { SOUND_LEGEND_TEXT } from '../core/sound-legend';

import { text } from '../i18n';
export function SplitSlider({ lang }: { lang: Lang }) {
  const [on, setOn] = useState(() => soundNow()?.split != null);
  const [x, setX] = useState<number | null>(null);
  useEffect(() => watchSplit((v) => { setOn(v); if (!v) { setX(null); setSplitHand(null); } }), []);
  useEffect(() => () => setSplitHand(null), []);
  if (!on) return null;
  const t = SOUND_LEGEND_TEXT[lang], v = Math.round(100 * (x ?? splitShown(soundNow()) ?? 0.5));
  const label = text(lang, 'map.theLineBetweenTheTwo');
  return (
    <div className="split-slider" onClick={(e) => e.stopPropagation()}>
      <input type="range" min={0} max={100} step={1} value={v} aria-label={label}
        aria-valuetext={`${t.ours} ${v} %, ${t.official} ${100 - v} %`}
        onChange={(e) => { const k = Number(e.target.value) / 100; setX(k); setSplitHand(k); }} />
    </div>
  );
}
