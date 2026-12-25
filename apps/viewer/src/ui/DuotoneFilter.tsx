// Duotone over the live map: an SVG filter (brightness, then a two-colour table per channel, blended with the map
// by the strength) set on the map's canvases. The export paints the same mapping into its frames.
import { duotoneColors, duotoneTables, type DuotoneLook } from '../core/duotone';

export function DuotoneFilter({ look }: { look: DuotoneLook }) {
  const c = duotoneColors(look);
  if (!c) return null;
  const [r, g, b] = duotoneTables(c);
  const k = Math.max(0, Math.min(1, look.strength));
  return (
    <>
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
        <filter id="od-duotone" colorInterpolationFilters="sRGB">
          <feColorMatrix type="matrix" values="0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0 0 0 1 0" result="grey" />
          <feComponentTransfer in="grey" result="tone">
            <feFuncR type="table" tableValues={r} />
            <feFuncG type="table" tableValues={g} />
            <feFuncB type="table" tableValues={b} />
          </feComponentTransfer>
          <feComposite in="tone" in2="SourceGraphic" operator="arithmetic" k1="0" k2={k} k3={1 - k} k4="0" />
        </filter>
      </svg>
      <style>{'.maplibregl-canvas { filter: url(#od-duotone); }'}</style>
    </>
  );
}
