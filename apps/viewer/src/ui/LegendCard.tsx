// The legend as a card (element 1, core/legend-card.ts): title, source line, unit, the ramp with tick marks or the
// swatches. In the inspector and, as a screen widget, on the map.
import type { ReactNode } from 'react';
import { tickStops } from '../core/legend-card';
import type { Lang } from '../core/types';

import { text } from '../i18n';
interface Props {
  title: string;
  source: string;
  lang: Lang;
  gradient?: { colors: string[]; ticks: string[]; unit?: string };
  /** The swatch list (categories), as the inspector draws it. */
  children?: ReactNode;
  className?: string;
  id?: string;
}

export function LegendCard({ title, source, lang, gradient, children, className = '', id }: Props) {
  const stops = gradient ? tickStops(gradient.ticks.length) : [];
  return (
    <figure className={`legend-card ${className}`} aria-labelledby={id ? `${id}-title` : undefined}>
      <figcaption>
        <strong id={id ? `${id}-title` : undefined}>{title}</strong>
        {source && <small className="legend-source">{source}</small>}
        {gradient?.unit && <small className="legend-unit mono">{gradient.unit}</small>}
      </figcaption>
      {gradient && (
        <div className="legend-ramp">
          <div className="gradient-bar" style={{ background: `linear-gradient(90deg, ${gradient.colors.join(', ')})` }} aria-hidden="true" />
          <div className="legend-ticks mono" aria-hidden="true">
            {gradient.ticks.map((tk, i) => <span key={tk + i} style={{ left: `${stops[i] * 100}%` }}>{tk}</span>)}
          </div>
          <p className="visually-hidden">{text(lang, 'map.scale')}: {gradient.ticks.join(', ')}{gradient.unit ? ` ${gradient.unit}` : ''}</p>
        </div>
      )}
      {children}
    </figure>
  );
}
