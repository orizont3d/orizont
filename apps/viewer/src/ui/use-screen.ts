// The screen around the map (App): full screen and its state, and the P key for photo mode (only the map, for captures
// and thumbnails; not while typing in a field).
import { useEffect, useRef, useState } from 'react';
import { singleKeysOn } from '../core/key-help';

/** Whether the page is full screen, and the toggle (refused or already out: nothing happens). */
export function useFullscreen(): [boolean, () => void] {
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    const onChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => { /* already out */ });
    else document.documentElement.requestFullscreen().catch(() => { /* not allowed here */ });
  };
  return [fullscreen, toggleFullscreen];
}

/** Photo mode (p=1 in the link, or the P key). */
export function usePhotoKey(toggle: () => void) {
  const latest = useRef(toggle);
  useEffect(() => { latest.current = toggle; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'p' || e.ctrlKey || e.metaKey || e.altKey || !singleKeysOn()) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      latest.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
