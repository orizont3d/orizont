// The places next door, as chips at the edge of the frame in their real direction ("<- GILAU", "BACIU ->"),
// turning with the map; click = fly there. Shown while the view is wide enough to care about the surroundings.
import { useEffect, useRef, useState } from 'react';
import type { Neighbour } from '../core/landmarks';
import { edgeChipsShown, edgeChipsWanted } from '../core/edge-chips';
import type { Camera, Lang } from '../core/types';

import { text as i18nText } from '../i18n';
interface Props { neighbours: Neighbour[]; cam?: Camera; lang: Lang; onFly: (n: Neighbour) => void; /** The globe projection: no chips. */ globe?: boolean; /** Shown whatever the link's flags (the simple interface's "Nearby towns" layer). */ forced?: boolean }

const INSET = { top: 90, bottom: 150 };

export function EdgeChips({ neighbours, cam, lang, onFly, globe = false, forced = false }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0, left: 0, right: 0 });
  const [wanted] = useState(() => forced || edgeChipsWanted(typeof window !== 'undefined' ? window.location.search : ''));
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => {
      const cs = getComputedStyle(document.documentElement);
      const px = (v: string) => parseFloat(v) || 0;
      setSize({ w: el.clientWidth, h: el.clientHeight, left: px(cs.getPropertyValue('--rail-width')) + 2 * px(cs.getPropertyValue('--gutter')), right: px(cs.getPropertyValue('--inspector-width')) + 2 * px(cs.getPropertyValue('--gutter')) });
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  if (!wanted) return null;
  if (!cam || !edgeChipsShown(cam.zoom, globe) || !size.w) return <div ref={box} className="edge-chips" />;
  const cx = (size.left + (size.w - size.right)) / 2; const cy = (INSET.top + (size.h - INSET.bottom)) / 2;
  const hw = (size.w - size.right - size.left) / 2 - 40; const hh = (size.h - INSET.bottom - INSET.top) / 2 - 16;
  return (
    <div ref={box} className="edge-chips">
      {hw > 80 && hh > 60 && neighbours.map((n) => {
        const a = ((n.bearing - cam.bearing) * Math.PI) / 180; // screen angle: 0 = up
        const dx = Math.sin(a); const dy = -Math.cos(a);
        const k = Math.min(hw / Math.max(1e-6, Math.abs(dx)), hh / Math.max(1e-6, Math.abs(dy)));
        const x = cx + dx * k; const y = cy + dy * k;
        const side = Math.abs(dx * k) >= hw - 1 ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'bottom' : 'top');
        const arrow = side === 'left' ? '←' : side === 'right' ? '→' : side === 'top' ? '↑' : '↓';
        const text = `${n.name.toUpperCase()} · ${n.km < 1 ? '<1' : Math.round(n.km)} km`;
        return (
          <button key={n.id} type="button" className={`chip edge-chip side-${side}`} style={{ left: x, top: y }} onClick={() => onFly(n)} title={i18nText(lang, 'map.flyTo', { name: n.name })}>
            {side === 'left' || side === 'top' ? `${arrow} ${text}` : `${text} ${arrow}`}
          </button>
        );
      })}
    </div>
  );
}
