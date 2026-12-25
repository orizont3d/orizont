import type { Camera, Lang } from '../core/types';

import { catalogPair } from '../i18n';
interface Props { cam: Camera; projection?: 'globe' | 'mercator'; lang: Lang }

const T = catalogPair('telemetry');

export function Telemetry({ cam, projection, lang }: Props) {
  const t = T[lang];
  const pitch = Math.max(0, Math.min(85, cam.pitch));
  // Horizon dial: a quarter arc from flat (0, right) to 85 degrees (up); the marker slides along it.
  const a = ((85 - pitch) / 85) * (Math.PI / 2);
  const px = 20 + 14 * Math.cos(a); const py = 20 - 14 * Math.sin(a);
  const z = Math.max(0, Math.min(20, cam.zoom));
  const zx = 4 + (z / 20) * 72;
  const label = `${t.bearing} ${Math.round(cam.bearing)}°, ${t.pitch} ${Math.round(cam.pitch)}°, ${t.zoom} ${cam.zoom.toFixed(1)}, ${projection === 'globe' ? t.globe : t.flat}`;
  return (
    <div className="telemetry-dials" role="img" aria-label={label}>
      <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="15" className="dial" />
        <text x="20" y="7.5" className="dial-text">N</text>
        <g transform={`rotate(${-cam.bearing} 20 20)`}>
          <path d="M20 8 L23 20 L20 17 L17 20 Z" className="needle" />
          <path d="M20 32 L23 20 L20 23 L17 20 Z" className="needle-tail" />
        </g>
        <circle cx="20" cy="20" r="1.5" className="pin" />
      </svg>
      <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
        <path d="M34 20 A14 14 0 0 0 20 6" className="dial" />
        <path d="M20 20 L34 20" className="dial-faint" />
        <line x1="20" y1="20" x2={px.toFixed(1)} y2={py.toFixed(1)} className="needle-line" />
        <circle cx={px.toFixed(1)} cy={py.toFixed(1)} r="2.2" className="pin" />
        <text x="8" y="34" className="dial-text">{Math.round(cam.pitch)}°</text>
      </svg>
      <svg width="80" height="40" viewBox="0 0 80 40" aria-hidden="true">
        <line x1="4" y1="22" x2="76" y2="22" className="dial" />
        {[[11, t.city], [14, t.hood], [17, t.building]].map(([zz, name]) => (
          <g key={String(zz)}>
            <line x1={4 + (Number(zz) / 20) * 72} y1="18" x2={4 + (Number(zz) / 20) * 72} y2="26" className="dial-faint" />
            <text x={4 + (Number(zz) / 20) * 72} y="35" className="dial-text">{name}</text>
          </g>
        ))}
        <circle cx={zx.toFixed(1)} cy="22" r="3" className="pin" />
        <text x={Math.min(70, Math.max(10, zx)).toFixed(1)} y="11" className="dial-text accent">z{cam.zoom.toFixed(1)}</text>
        <text x="76" y="11" className="dial-text" textAnchor="end">{projection === 'globe' ? t.globe : t.flat}</text>
      </svg>
    </div>
  );
}
