// A small map of the place for each story: the outline, and where the story's first step looks (a view cone from
// the camera's bearing; a ring when the step sees the whole Earth). Drawn from data, so every new story has one.
import type { Outline } from '../core/boundary';

interface Props {
  outline: Outline | null;
  /** lng, lat, zoom, bearing, pitch of the first step. */
  cam: [number, number, number, number, number];
  color: string;
  width?: number;
  height?: number;
}

export function MiniMap({ outline, cam, color, width = 72, height = 44 }: Props) {
  if (!outline) return <svg className="minimap" width={width} height={height} aria-hidden="true" />;
  const [w, s, e, n] = outline.bbox;
  const kx = Math.cos(((s + n) / 2) * Math.PI / 180);
  const pad = 3;
  const scale = Math.min((width - 2 * pad) / ((e - w) * kx), (height - 2 * pad) / (n - s));
  const ox = (width - (e - w) * kx * scale) / 2; const oy = (height - (n - s) * scale) / 2;
  const px = (lng: number) => ox + (lng - w) * kx * scale;
  const py = (lat: number) => oy + (n - lat) * scale;
  const path = outline.rings.map((r) => r.map((c, i) => `${i ? 'L' : 'M'}${px(c[0]).toFixed(1)} ${py(c[1]).toFixed(1)}`).join('') + 'Z').join('');
  const [lng, lat, zoom, bearing] = cam;
  const cx = Math.min(width - 2, Math.max(2, px(lng))); const cy = Math.min(height - 2, Math.max(2, py(lat)));
  // The view: a cone whose length follows the zoom (wide at low zoom), pointing where the camera looks.
  const whole = zoom < 9;
  const len = Math.min(26, Math.max(6, 2.2 * Math.pow(2, 14.5 - zoom)));
  return (
    <svg className="minimap" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <path d={path} className="minimap-outline" />
      {whole ? (
        <circle cx={cx} cy={cy} r={Math.min(width, height) / 2 - 4} fill="none" stroke={color} strokeWidth={1.2} strokeDasharray="2 2" />
      ) : (
        <polygon points={`0,0 ${(-len * 0.55).toFixed(1)},${(-len).toFixed(1)} ${(len * 0.55).toFixed(1)},${(-len).toFixed(1)}`} transform={`translate(${cx} ${cy}) rotate(${bearing})`} fill={color} fillOpacity={0.35} stroke={color} strokeWidth={0.8} />
      )}
      <circle cx={cx} cy={cy} r={2.2} fill={color} />
    </svg>
  );
}
