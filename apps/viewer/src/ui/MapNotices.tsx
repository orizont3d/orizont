// What the map says over itself: a layer with no records here (NULL: missing is not zero), and the WebGL context
// taken away by the browser (reload; the view stays in the link).
import { useSyncExternalStore } from 'react';
import { liveFailed, liveState, liveVersion, onLive, type LiveId } from '../core/live-status';
import type { Lang } from '../core/types';

import { text } from '../i18n';
import { NO_DATA } from './NoData';
/** The layer exists, its data does not: said as such, never drawn as zero. */
export function NullCard({ layer, place, lang }: { layer: string; place: string; lang: Lang }) {
  return (
    <div className="panel null-card" role="status">
      <strong>{NO_DATA[lang].title}</strong>
      <p>{text(lang, 'notices.noRecordsInMissingIs', { layer, place })}</p>
    </div>
  );
}

/** The WebGL context is gone: an alert with the one way back. */
export function MapLost({ lang }: { lang: Lang }) {
  return (
    <div className="panel map-error" role="alert">
      <strong>{text(lang, 'notices.theMapStopped')}</strong>
      <p>{text(lang, 'notices.theBrowserTookTheWebgl')}</p>
      <button type="button" className="primary-action" onClick={() => window.location.reload()}>{text(lang, 'notices.reload')}</button>
    </div>
  );
}

/** A layer read live whose service did not answer: said over the map, nothing drawn in its place. */
export function LiveFailNotice({ id, layer, lang }: { id: LiveId; layer: string; lang: Lang }) {
  useSyncExternalStore(onLive, liveVersion);
  if (!liveFailed(liveState(id))) return null;
  return (
    <div className="panel null-card" role="status">
      <strong>{text(lang, 'notices.serviceUnavailable')}</strong>
      <p>{text(lang, 'notices.theOnlineServiceDidNot', { layer })}</p>
    </div>
  );
}
