// The travel modes as one bar of icons with their keys (finish F16): 1 on foot, 2 by car, 3 by plane, Esc back to the
// map. Shown only while driving or walking; the keys are ignored while typing in a field.
import { useEffect } from 'react';
import { Bike, Car, Footprints, Plane } from 'lucide-react';
import type { Lang } from '../core/types';
import { travelForKey, travelModes, type Travel } from '../core/travel-modes';

import { catalogPair } from '../i18n';
const T = catalogPair('travelBar');
const ICON = { walk: Footprints, car: Car, bike: Bike, plane: Plane };

export default function TravelBar({ current, hasWalk, hasBike = false, lang, onPick, onExit }: { current: Travel; hasWalk: boolean; hasBike?: boolean; lang: Lang; onPick: (m: Travel) => void; onExit: () => void }) {
  const t = T[lang];
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      // The drive panel leaves on Escape itself; the walk has no key of its own.
      if (e.key === 'Escape' && current === 'walk') { onExit(); return; }
      const m = travelForKey(e.key, hasWalk, hasBike);
      if (m && m !== current) { e.preventDefault(); onPick(m); }
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, [current, hasWalk, hasBike, onPick, onExit]);
  return (
    <div className="panel" role="group" aria-label={t.label}
      style={{ position: 'fixed', top: 'calc(var(--hud-height, 64px) + 8px)', left: '50%', transform: 'translateX(-50%)', zIndex: 5, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8, alignItems: 'center', padding: '4px 8px', maxWidth: 'calc(100vw - 32px)' }}>
      <div className="segmented">
        {travelModes(hasWalk, hasBike).map((m) => {
          const Icon = ICON[m.id];
          return (
            <button key={m.id} type="button" aria-pressed={m.id === current} className={m.id === current ? 'is-active' : ''} aria-keyshortcuts={m.key}
              onClick={() => onPick(m.id)}><Icon size={13} strokeWidth={1.5} aria-hidden="true" /> {t[m.id]} <kbd>{m.key}</kbd></button>
          );
        })}
      </div>
      <span className="small muted mono">{t.esc}</span>
    </div>
  );
}
