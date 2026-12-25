import { useEffect, useState, useSyncExternalStore } from 'react';
import { caughtErrors, dismissErrors, informative, onErrors, setErrorRoute, type CaughtError, type ErrorRoute } from '../core/errors';
import type { Lang } from '../core/types';

import { text } from '../i18n';

/** How long an informative notice stays when nobody reads it. */
export const AUTO_CLOSE_MS = 10_000;

/** A retry exists only for a part of the code that did not load (the reload asks for it again); a data file or a script
 *  error has none of its own. */
export const retryable = (e: CaughtError) => e.source === 'chunk';

/** `route` is the kind of page, `routeKey` names it (a city's id, a story's id): a new key empties the notice. Without
 *  them (a page of its own, a test) the notice is not tied to a route. */
export function ErrorNotice({ lang, route, routeKey, reload = () => window.location.reload() }: { lang: Lang; route?: ErrorRoute; routeKey?: string; reload?: () => void }) {
  const errors = useSyncExternalStore(onErrors, caughtErrors, caughtErrors);
  useEffect(() => { if (route) setErrorRoute(routeKey ?? route, route); }, [route, routeKey]);
  if (!errors.length) return null;
  // its own component: the hover and the focus start again with each notice
  return <Notice lang={lang} route={route} reload={reload} errors={errors} />;
}

function Notice({ lang, route, reload, errors }: { lang: Lang; route?: ErrorRoute; reload: () => void; errors: CaughtError[] }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const passive = errors.every(informative);
  useEffect(() => {
    if (!passive || hovered || focused) return;
    const t = setTimeout(dismissErrors, AUTO_CLOSE_MS);
    return () => clearTimeout(t);
  }, [errors, passive, hovered, focused]);
  const shown = errors[errors.length - 1];
  return (
    <div className="panel error-notice" role="status" aria-live="polite" data-route={route}
      onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false); }}>
      <strong>{text(lang, 'notices.somethingDidNotLoad')}</strong>
      <p className="small mono">{text(lang, 'notices.code', { code: shown.code })}</p>
      <div className="error-notice-actions">
        {retryable(shown) && <button type="button" className="chip" onClick={reload}>{text(lang, 'notices.tryAgain')}</button>}
        <button type="button" className="chip" onClick={dismissErrors}>{text(lang, 'notices.close')}</button>
      </div>
    </div>
  );
}
