import { useEffect, useRef, useState } from 'react';
import { singleKeysOn } from '../core/key-help';
import { decodeLook } from '../core/look-link';
import { PRELAUNCH_TUNE_BUTTON } from '../core/prelaunch';
import type { Theme } from '../core/types';

/** The look tuned by hand over the theme: the tuning panel (open or not, the T key, `?tune=1` kept in the link), the
 *  preset the link names (`?preset=`), and the edits themselves (`tune`, from the panel or from a link's `look=`). */
export function useLookTuning(themeId: string) {
  // The look as shown: the theme, its preset (?preset=<name>) and the tuning panel's edits.
  const [tuneOn, setTuneOn] = useState(() => import.meta.env.VITE_PUBLIC !== '1' && new URLSearchParams(window.location.search).get('tune') === '1');
  // The T key opens and closes it too (not while typing), and the link keeps?tune=1 while it is open, so a reload or
  // a shared link opens it again.
  useEffect(() => {
    if (!PRELAUNCH_TUNE_BUTTON) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== 't' && e.key !== 'T') || e.repeat) return;
      if (e.ctrlKey || e.metaKey || e.altKey || !singleKeysOn()) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      setTuneOn((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    try {
      const u = new URL(window.location.href);
      if (tuneOn) u.searchParams.set('tune', '1'); else u.searchParams.delete('tune');
      if (u.href !== window.location.href) window.history.replaceState(window.history.state, '', u.href);
    } catch { /* the address stays as it was */ }
  }, [tuneOn]);
  const [presetName] = useState(() => new URLSearchParams(window.location.search).get('preset'));
  // A link may carry a tuned look (look=), applied over the theme until the theme changes.
  const [tune, setTune] = useState<Partial<Theme>>(() => (decodeLook(new URLSearchParams(window.location.search).get('look')) ?? {}) as Partial<Theme>);
  const firstTheme = useRef(themeId);
  useEffect(() => { if (themeId !== firstTheme.current) { firstTheme.current = themeId; setTune({}); } }, [themeId]);
  return { tuneOn, setTuneOn, presetName, tune, setTune };
}
