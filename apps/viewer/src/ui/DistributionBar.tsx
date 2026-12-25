import { useEffect, useRef, useState } from 'react';
import { labelFits } from '../core/label-fit';

type Part = { label: string; value: number; color: string };

/** The inspector's stacked bar of shares. A share is written inside its segment only where it fits (the segment's
 *  real width against the text's); every segment keeps a title and an accessible name (label and share), and the keys
 *  under the bar name them all. `readableOn` picks the text colour for a fill. */
export function DistributionBar({ parts, readableOn }: { parts: Part[]; readableOn: (hex: string) => string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(280);
  useEffect(() => {
    const el = ref.current, ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => setW(el?.clientWidth || 280));
    if (el) ro?.observe(el);
    return () => ro?.disconnect();
  }, []);
  const total = Math.max(1, parts.reduce((a, d) => a + d.value, 0));
  const pct = (d: Part) => `${Math.round((100 * d.value) / total)}%`;
  return (
    <div ref={ref} className="distribution-bar" role="group" aria-label={parts.map((d) => `${d.label} ${pct(d)}`).join(', ')}>
      {parts.map((d) => {
        const name = `${d.label}: ${pct(d)}`;
        return <span key={d.label} role="img" tabIndex={0} aria-label={name} title={name} style={{ width: `${(100 * d.value) / total}%`, background: d.color, color: readableOn(d.color) }}>{labelFits(pct(d), (w * d.value) / total, 9) ? pct(d) : ''}</span>;
      })}
    </div>
  );
}
