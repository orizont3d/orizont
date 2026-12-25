// The 2D / 3D switch of the map, in the top bar and in the notice of the light mode. A switch as in the ARIA
// Authoring Practices: a button with role="switch", its name fixed ("3D map"), its state in aria-checked and in
// words beside it (2D / 3D, never by color alone); Space and Enter toggle it (the button's own); 44 px to touch.
import type { MapMode } from '../core/lite-mode';
import type { Lang } from '../core/types';
import { text } from '../i18n';

/** What the switch shows and says for a state (pure, for the tests). */
export function switchView(lite: boolean, lang: Lang) {
  return {
    checked: !lite,
    name: text(lang, 'mapMode.name'),
    state: text(lang, lite ? 'mapMode.off' : 'mapMode.on'),
    title: text(lang, lite ? 'mapMode.toFull' : 'mapMode.toFlat'),
    next: (lite ? '3d' : '2d') as MapMode,
  };
}

export function ModeSwitch({ lite, lang, onMode, where = 'bar' }: { lite: boolean; lang: Lang; onMode: (mode: MapMode) => void; where?: 'bar' | 'notice' }) {
  const v = switchView(lite, lang);
  return (
    <button type="button" role="switch" aria-checked={v.checked} className={`mode-switch mode-switch-${where}${lite ? '' : ' is-on'}`} title={v.title} onClick={() => onMode(v.next)}>
      <span className="mode-switch-name">{v.name}</span>
      <span className="mode-switch-track" aria-hidden="true"><span className="mode-switch-thumb" /></span>
      <span className="mode-switch-state" aria-hidden="true">{v.state}</span>
    </button>
  );
}
