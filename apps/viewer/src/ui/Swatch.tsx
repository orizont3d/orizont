// A legend swatch that looks like the thing it stands for: a line (solid or dashed), a point or an area.
// The kind comes from the legend item when it says so, else from the first module layer painted in that colour.

import type { SwatchKind } from './swatch-kind';

export function Swatch({ color, kind }: { color: string; kind: SwatchKind }) {
  if (kind === 'fill') return <span className="swatch" style={{ background: color }} aria-hidden="true" />;
  return (
    <svg className="swatch swatch-shape" width="18" height="12" viewBox="0 0 18 12" aria-hidden="true">
      {kind === 'point' ? <circle cx="9" cy="6" r="3.5" fill={color} /> : <path d="M1 6 H17" stroke={color} strokeWidth="2.5" strokeLinecap={kind === 'dashed' ? 'butt' : 'round'} strokeDasharray={kind === 'dashed' ? '4 3' : kind === 'dotted' ? '0.1 4' : undefined} />}
    </svg>
  );
}
