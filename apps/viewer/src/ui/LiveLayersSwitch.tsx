// The global view's visible entry on the start globe, "Live layers". The same switch as each layer of the layers panel
// (GlobeLayersPanel: an APG switch, a real <button role="switch" aria-checked>, 44 px, the focus ring, no motion),
// with one line under it that says where the layers are read from. Off on every load; nothing is read before the
// visitor turns it on (ui/use-global-layers.ts).
import { useId } from 'react';
import { text } from '../i18n';
import type { Lang } from '../core/types';

export interface LiveLayersEntry { on: boolean; onToggle: () => void }

export function LiveLayersSwitch({ lang, on, onToggle }: LiveLayersEntry & { lang: Lang }) {
  const hint = useId();
  return (
    <div className="home-live">
      <button type="button" role="switch" aria-checked={on} aria-describedby={hint} className="gl-switch home-live-switch" onClick={onToggle}>
        <span className="gl-track" aria-hidden="true"><span className="gl-thumb" /></span>
        <span className="gl-label">{text(lang, 'globalView.entry')}</span>
      </button>
      <p id={hint} className="small muted home-live-hint">{text(lang, 'globalView.entryHint')}</p>
    </div>
  );
}
