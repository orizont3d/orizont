// The right column of the new layout: the layer stack takes every pixel from the top gutter down to the time card, its
// list scrolls inside it, and the inspector (legend / numbers / data / source) folds into one section under it, closed
// by default, so it no longer takes the height while closed. APG Disclosure: the header button carries aria-expanded
// and aria-controls; the content is hidden, not removed. Its state stays in this browser (try / catch: storage may be
// off). "Show in the inspector" on a layer row opens it (a user asked for it). No animation; the section's open height
// is fixed (a share of the column), so opening it never reflows the inspector's own content. Under 1200 px the bottom
// sheet is unchanged (the Shell does not use this column there); without the flags the old layout is unchanged.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { Lang } from '../core/types';

export const MORE_KEY = 'od-right-more-open';
/** The share of the column the open inspector takes (the layers keep the rest). */
export const MORE_OPEN_SHARE = '45%';
const W = {
  en: { more: 'Legend, numbers and sources' },
  ro: { more: 'Legenda, cifre și surse' },
};

/** The column's stylesheet, installed once as a style element (the entry stylesheet is at its budget). */
export function rightColumnCss(): string {
  return [
    `.od-right-col { position: absolute; z-index: 10; right: var(--gutter); top: var(--gutter); bottom: calc(var(--time-h, 76px) + var(--gutter) + var(--space-3)); width: var(--inspector-width); display: flex; flex-direction: column; gap: var(--space-3); pointer-events: none; }`,
    `.od-right-col > * { pointer-events: auto; }`,
    `.od-right-col > .layers { position: static; inset: auto; width: auto; max-height: none; flex: 1 1 auto; min-height: 0; }`,
    `.od-right-col > .layers .layer-groups { flex: 1 1 auto; min-height: 0; overflow: auto; overscroll-behavior: contain; scrollbar-gutter: stable; }`,
    `.od-right-more { position: static; flex: 0 0 auto; display: flex; flex-direction: column; min-height: 0; overflow: hidden; }`,
    `.od-right-more.is-open { flex: 0 0 ${MORE_OPEN_SHARE}; }`,
    `.od-right-more-btn { display: flex; align-items: center; justify-content: space-between; gap: var(--space-2); width: 100%; min-height: 44px; margin: 0; padding: 0 var(--space-4); background: transparent; border: 0; color: var(--text-primary); font: 600 max(11px, var(--text-floor, 0px)) var(--font-mono); letter-spacing: .08em; text-transform: uppercase; cursor: pointer; text-align: left; }`,
    `.od-right-more-btn:hover { color: var(--accent-primary); }`,
    `.od-right-more-body { flex: 1 1 auto; min-height: 0; overflow: auto; overscroll-behavior: contain; scrollbar-gutter: stable; border-top: 1px solid var(--border-default); }`,
    `.od-right-more-body .inspector { position: static; inset: auto; width: auto; max-height: none; overflow: visible; border: 0; border-radius: 0; background: transparent; box-shadow: none; backdrop-filter: none; }`,
    `.od-right-more h2 { margin: 0; font-size: inherit; }`,
  ].join('\n');
}

export function installRightColumn(doc: Document = document): void {
  if (doc.getElementById('od-right-col-css')) return;
  const el = doc.createElement('style');
  el.id = 'od-right-col-css';
  el.textContent = rightColumnCss();
  doc.head.appendChild(el);
}

function storedOpen(): boolean {
  try { return typeof localStorage !== 'undefined' && localStorage.getItem(MORE_KEY) === '1'; } catch { return false; }
}

export function RightColumn({ lang, layers, inspector }: { lang: Lang; layers: ReactNode; inspector: ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(storedOpen);
  const col = useRef<HTMLDivElement>(null);
  useEffect(() => { installRightColumn(); }, []);
  const set = (next: boolean) => {
    setOpen(next);
    try { localStorage.setItem(MORE_KEY, next ? '1' : '0'); } catch { /* storage off */ }
  };
  // A click on a layer's "Show in the inspector" opens the section (capture: before the row's own handler re-renders).
  useEffect(() => {
    const el = col.current;
    if (!el) return;
    const onClick = (e: Event) => { if ((e.target as Element | null)?.closest?.('.inspect-button')) set(true); };
    el.addEventListener('click', onClick, true);
    return () => el.removeEventListener('click', onClick, true);
  }, []);
  const Icon = open ? ChevronDown : ChevronUp;
  // The layer stack hidden (layersOpen off): the inspector stands alone as before, the whole column.
  if (!layers) return <>{inspector}</>;
  return (
    <div ref={col} className="od-right-col">
      {layers}
      {inspector ? (
        <section className={`panel od-right-more${open ? ' is-open' : ''}`} aria-labelledby={`${id}-h`}>
          <h2 id={`${id}-h`}>
            <button type="button" className="od-right-more-btn" aria-expanded={open} aria-controls={`${id}-b`} onClick={() => set(!open)}>
              <span>{W[lang].more}</span>
              <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </h2>
          <div id={`${id}-b`} className="od-right-more-body" hidden={!open}>{inspector}</div>
        </section>
      ) : null}
    </div>
  );
}
