// The whole page as someone with a colour vision deficiency sees it: an SVG colour matrix (Machado 2009, applied in
// linear RGB as the matrices expect) on the app's root, so the map, its 3D layers and the panels are seen together;
// or in greys (achromatopsia). Off by default; `?tune=1`, "Colour vision".
import { MACHADO, type Deficiency } from '../core/color';

export type VisionMode = 'off' | Deficiency | 'achromatopsia';

const row = (m: number[], i: number) => `${m[i * 3]} ${m[i * 3 + 1]} ${m[i * 3 + 2]} 0 0`;
export function visionMatrix(mode: Exclude<VisionMode, 'off'>): string {
  const m = mode === 'achromatopsia' ? [0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722] : MACHADO[mode];
  return `${row(m, 0)}  ${row(m, 1)}  ${row(m, 2)}  0 0 0 1 0`;
}

export function VisionFilter({ mode }: { mode: VisionMode }) {
  if (mode === 'off') return null;
  return (
    <>
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
        <filter id="od-vision" colorInterpolationFilters="linearRGB">
          <feColorMatrix type="matrix" values={visionMatrix(mode)} />
        </filter>
      </svg>
      <style>{'#root { filter: url(#od-vision); }'}</style>
    </>
  );
}
