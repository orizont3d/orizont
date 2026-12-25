// "Map only": Ctrl+\ (Cmd+\) hides every panel and tool; the map, its attribution and scale stay, and one button
// brings the panels back (the key does too). The "?" key opens the keyboard list (KeysDialog, lazy). The state is a
// class on <html>, so the frame's stylesheet hides the chrome without every panel knowing about it. Not the photo mode
// (P): that one is for captures and hides the attribution's corner too.
import './MapOnly.styles.css';
import { useEffect, useRef, useState } from 'react';
import { helpKeyAction, singleKeysOn, showKeys, MAP_ONLY_KEYS } from '../core/key-help';
import type { Lang } from '../core/types';
import { viewerBus } from '../core/viewer-bus';

import { catalogPair } from '../i18n';
export const MAP_ONLY_CLASS = 'od-map-only';

/** The "?" and Ctrl+\ keys, and the map-only state on <html>. */
export function useFrameKeys(): { mapOnly: boolean; toggleMapOnly: () => void; helpOpen: boolean; setHelpOpen: (v: boolean) => void; said: string } {
  const [mapOnly, setMapOnly] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  // what Ctrl+Z / Ctrl+Shift+Z did, for the live region ("Undone: Tune Bloom: strength")
  const [said, setSaid] = useState('');
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const act = helpKeyAction(e, singleKeysOn());
      if (!act) return;
      if (act === 'undo' || act === 'redo') {
        // only when the viewer's bus has something to undo: otherwise the key is left to the page
        const snap = viewerBus.getSnapshot();
        if (act === 'undo' ? !snap.canUndo : !snap.canRedo) return;
        e.preventDefault();
        const c = act === 'undo' ? viewerBus.undo() : viewerBus.redo();
        if (c) setSaid(`${act === 'undo' ? 'Undone' : 'Redone'}: ${c.label}`);
        return;
      }
      e.preventDefault();
      if (act === 'help') setHelpOpen(true); else setMapOnly((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle(MAP_ONLY_CLASS, mapOnly);
    // the map's canvas fills what the panels leave: the same nudge the start screen's bare toggle gives
    window.setTimeout(() => window.dispatchEvent(new Event('od:relayout')), 0);
    return () => document.documentElement.classList.remove(MAP_ONLY_CLASS);
  }, [mapOnly]);
  return { mapOnly, toggleMapOnly: () => setMapOnly((v) => !v), helpOpen, setHelpOpen, said };
}

const T = catalogPair('mapOnly');

/** The one control left in map-only: it brings the panels back and takes the focus when the mode starts, so a keyboard
 *  user is never left on a hidden control. */
export function MapOnlyRestore({ lang, on, onBack, said = '' }: { lang: Lang; on: boolean; onBack: () => void; said?: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (on) ref.current?.focus(); }, [on]);
  const keys = showKeys(MAP_ONLY_KEYS, lang, /Mac|iPhone|iPad/.test(typeof navigator === 'undefined' ? '' : navigator.platform || ''));
  return (
    <>
      <p className="visually-hidden" role="status">{on ? T[lang].status : said}</p>
      {on && <button ref={ref} type="button" className="chip map-only-back" aria-keyshortcuts="Control+Backslash Meta+Backslash" onClick={onBack}>{T[lang].back} <kbd>{keys}</kbd></button>}
    </>
  );
}
