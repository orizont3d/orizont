// A step's text with its numbers as real buttons: each lights its callout on the map and is lit when the
// callout is clicked there (core/marks.ts). Loaded only for a text that has marks.
import './mark-text.css';
import { useEffect, useState } from 'react';
import { markNow, onMark, setMark } from '../core/marks';
import type { Lang } from '../core/types';

const T = { ro: 'Arată pe hartă', en: 'Show on the map' };

export default function MarkText({ text, lang, labels, active }: { text: string; lang: Lang; labels: Record<number, string>; active: boolean }) {
  const [mark, set] = useState(markNow());
  useEffect(() => onMark(set), []);
  return <>{text.split(/\[(\d)\]/).map((p, i) => {
    if (i % 2 === 0) return p;
    const n = Number(p); const on = active && n === mark;
    return <button key={i} type="button" className={`mark-no${on ? ' is-marked' : ''}`} aria-pressed={on} disabled={!active}
      aria-label={`${T[lang]}: ${n}${labels[n] ? ` · ${labels[n]}` : ''}`} onClick={() => setMark(on ? null : n)}>{n}</button>;
  })}</>;
}
