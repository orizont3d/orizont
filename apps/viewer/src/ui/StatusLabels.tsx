// The status labels: stacked bottom-left, an eyebrow in capitals over its value: the layer the inspector shows, the
// place, the view. For the clips and the eye; the layer's change is read out politely, the view (it changes with
// every move) is not.
import type { Lang } from '../core/types';
import { viewLine } from '../core/hud';

import { catalogPair } from '../i18n';
const T = catalogPair('statusLabels');

export function StatusLabels({ layer, place, cam, lang }: { layer?: string; place: string; cam?: { zoom?: number; pitch?: number; bearing?: number }; lang: Lang }) {
  const t = T[lang];
  return (
    <dl className="status-labels mono">
      <div><dt>{t.layer}</dt><dd aria-live="polite">{layer ?? t.none}</dd></div>
      <div><dt>{t.place}</dt><dd>{place}</dd></div>
      <div><dt>{t.view}</dt><dd>{viewLine(cam)}</dd></div>
    </dl>
  );
}
