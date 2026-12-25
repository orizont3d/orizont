// The camera widget's saved views: save the view in front of you, fly back to any of them, delete one; real
// buttons, so the keyboard and a screen reader have the same list.
import { useEffect, useState } from 'react';
import { loadViews, storeViews, withView } from '../core/saved-views';
import type { Camera, Lang } from '../core/types';

import { catalogPair } from '../i18n';
const T = catalogPair('savedViews');

export function SavedViews({ place, cam, lang, onGo }: { place: string; cam: Camera; lang: Lang; onGo: (cam: Camera) => void }) {
  const t = T[lang];
  const [views, setViews] = useState<Camera[]>(() => loadViews(place));
  useEffect(() => { setViews(loadViews(place)); }, [place]);
  const put = (v: Camera[]) => { setViews(v); storeViews(place, v); };
  return (
    <div className="small" role="group" aria-label={t.list}>
      <button type="button" className="text-button" onClick={() => put(withView(views, cam))}>{t.save}</button>
      {views.length > 0 && (
        <ol style={{ margin: '4px 0', paddingLeft: 18 }}>
          {views.map((v, i) => (
            <li key={`${v.lng},${v.lat},${v.zoom},${i}`}>
              <button type="button" className="text-button" aria-label={`${t.go} ${t.view.toLowerCase()} ${i + 1}`} onClick={() => onGo(v)}>{t.view} {i + 1} · z{v.zoom.toFixed(1)}</button>{' '}
              <button type="button" className="text-button" aria-label={`${t.del} ${t.view.toLowerCase()} ${i + 1}`} onClick={() => put(views.filter((_, k) => k !== i))}>×</button>
            </li>
          ))}
        </ol>
      )}
      <p className="muted" style={{ margin: 0 }}>{t.note}</p>
    </div>
  );
}
