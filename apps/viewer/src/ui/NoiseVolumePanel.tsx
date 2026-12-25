// The sea of sound's panel: the colour ramp as a gradient bar, the histogram slider that filters the cells by value
// (bars inside the range in colour, outside nearly black), the 24-hour curve of the key states with the hour shown,
// and the exaggeration stated in words (the ruler in the scene has a step every 10 dB). Cluj's hourly profile is an
// estimate (a typical urban traffic day on the road classes), said on the panel.
import { useEffect, useMemo, useState } from 'react';
import type { Lang, Place } from '../core/types';
import { histogram, KEY_HOURS, keyShift, VOLUME_STOPS, type NoiseGrid, type NoiseVolumeLook } from '../core/noise-volume';
import { localIso } from '../core/time';
import { soundReliefNote, type SoundReliefLook } from '../core/sound-relief';
import { loadNoiseGrid, setVolumeRange, volumeRange } from '../map/noise-volume-data';

import { text } from '../i18n';
/** `relief` when the sea is drawn as the relief,
 *  so the panel says what is on the map. */
interface Props { place: Place; lang: Lang; t?: string; look: NoiseVolumeLook; relief?: SoundReliefLook | null }
const FROM = 45, TO = 81, STEP = 2;
const T = {
  ro: { title: 'Marea de sunet (estimat), aceeași legendă ca străzile', range: 'Arată celulele între', min: 'de la (dB)', max: 'până la (dB)', scale: (m: number) => `Exagerare: 1 dB = ${m} m în înălțime, de la sol (fără legătură cu clădirile); rigla din scenă are o treaptă la fiecare 10 dB (${10 * m} m); curbele de pe mare sunt la fiecare 5 dB.`,
    cloudScale: (m: number, knee: number, x: number) => `Exagerare neliniară: norul urcă ${m} m pentru fiecare dB peste 45 până la ${knee} dB, apoi de ${x} ori mai abrupt (vârfurile de pe intersecțiile cele mai zgomotoase), de la sol; rigla din scenă are o treaptă la fiecare 10 dB.`,
    decorative: 'Formele norului (marginile rupte, golurile, umflăturile) sunt decorative, din zgomot 3D; doar culoarea, acoperirea și înălțimea vin din estimarea de zgomot. Rigla măsoară înălțimea, nu formele.',
    profile: 'Profil orar estimat, nu măsurat: o zi tipică de trafic pe clasele de drum; stările-cheie la 8, 13, 18 și 23.', hour: 'ora', noData: 'Grila de zgomot nu s-a încărcat.', cells: 'celule de 25 m' },
  en: { title: 'Sea of sound (estimated), the same legend as the streets', range: 'Show the cells between', min: 'from (dB)', max: 'to (dB)', scale: (m: number) => `Exaggeration: 1 dB = ${m} m in height, from the ground (nothing to do with the buildings); the ruler in the scene has a step every 10 dB (${10 * m} m); the lines on the sea are every 5 dB.`,
    cloudScale: (m: number, knee: number, x: number) => `Nonlinear exaggeration: the cloud rises ${m} m for each dB above 45 up to ${knee} dB, then ${x} times as steeply (the peaks over the loudest crossings), from the ground; the ruler in the scene has a step every 10 dB.`,
    decorative: 'The cloud\'s shapes (the torn edges, the holes, the billows) are decorative, from 3D noise; only its color, cover and height come from the noise estimate. The ruler measures the height, not the shapes.',
    profile: 'Hourly profile estimated, not measured: a typical traffic day on the road classes; key states at 8, 13, 18 and 23.', hour: 'hour', noData: 'The noise grid did not load.', cells: 'cells of 25 m' },
};

export function NoiseVolumePanel({ place, lang, t, look, relief }: Props) {
  const tx = T[lang];
  const [grid, setGrid] = useState<{ id: string; g: NoiseGrid | null } | null>(null);
  const [range, setRange] = useState<[number, number]>(volumeRange());
  useEffect(() => { let alive = true; void loadNoiseGrid(place.id).then((g) => { if (alive) setGrid({ id: place.id, g }); }); return () => { alive = false; }; }, [place.id]);
  const [now, setNow] = useState(() => localIso(new Date(), place.timezone));
  useEffect(() => {
    if (t) return;
    const tick = () => setNow(localIso(new Date(), place.timezone));
    const first = window.setTimeout(tick, 0), id = window.setInterval(tick, 60_000);
    return () => { window.clearTimeout(first); window.clearInterval(id); };
  }, [t, place.timezone]);
  const hourIso = t ?? now;
  const hour = Number(hourIso.slice(11, 13)) + Number(hourIso.slice(14, 16)) / 60;
  const shift = keyShift(hour);
  const g = grid?.id === place.id ? grid.g : undefined;
  const bins = useMemo(() => (g ? histogram(g, Math.round(shift * 2) / 2, FROM, TO, STEP) : []), [g, shift]);
  const peak = Math.max(1, ...bins);
  const set = (r: [number, number]) => { setRange(r); setVolumeRange(r); };
  const grad = `linear-gradient(90deg, ${VOLUME_STOPS.map(([d, c]) => `${c} ${((d - FROM) / (TO - FROM)) * 100}%`).join(', ')})`;
  const curve = useMemo(() => Array.from({ length: 49 }, (_, i) => i / 2).map((h) => [h, keyShift(h)] as const), []);
  const lo = Math.min(...curve.map((c) => c[1])), hi = Math.max(...curve.map((c) => c[1]));
  const cx = (h: number) => (h / 24) * 280, cy = (v: number) => 34 - ((v - lo) / Math.max(0.1, hi - lo)) * 30;

  if (g === null) return <section className="panel" aria-label={tx.title} style={{ position: 'absolute', left: 16, bottom: 'calc(var(--time-h, 120px) + 24px)', zIndex: 21, padding: 10, width: 300 }}><p className="small">{tx.noData}</p></section>;
  if (!g) return null;
  return (
    <section className="panel" aria-label={tx.title} style={{ position: 'absolute', left: 16, bottom: 'calc(var(--time-h, 120px) + 24px)', zIndex: 21, padding: '10px 12px', width: 304, font: '500 11px/1.4 var(--font-ui, sans-serif)' }}>
      <strong className="small">{tx.title}</strong>
      <div aria-hidden="true" style={{ height: 10, borderRadius: 3, background: grad, margin: '6px 0 2px' }} />
      <div className="mono muted" aria-hidden="true" style={{ position: 'relative', height: 12, fontSize: 'max(10px, var(--text-floor, 0px))' }}>{VOLUME_STOPS.map(([d]) => <span key={d} style={{ position: 'absolute', left: `${((d - FROM) / (TO - FROM)) * 100}%`, transform: 'translateX(-50%)' }}>{d}</span>)}</div>
      <svg viewBox={`0 0 ${bins.length * 10} 40`} width="100%" height="40" role="img" aria-label={`${g.count} ${tx.cells}`} style={{ display: 'block', marginTop: 6 }}>
        {bins.map((n, i) => {
          const db = FROM + i * STEP + STEP / 2, inside = db >= range[0] && db <= range[1];
          const c = VOLUME_STOPS.reduce((acc, [d, col]) => (db >= d ? col : acc), VOLUME_STOPS[0][1]);
          const h = (Math.sqrt(n) / Math.sqrt(peak)) * 38;
          return <rect key={i} x={i * 10 + 1} y={40 - h} width={8} height={h} fill={inside ? c : '#1b1d1f'} />;
        })}
      </svg>
      <fieldset style={{ border: 0, padding: 0, margin: '4px 0' }}>
        <legend className="small">{tx.range}</legend>
        <label className="small" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>{tx.min} <input type="range" min={FROM} max={TO + 15} step={1} value={range[0]} onChange={(e) => set([Math.min(Number(e.target.value), range[1]), range[1]])} style={{ flex: 1 }} /> <span className="mono">{range[0]}</span></label>
        <label className="small" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>{tx.max} <input type="range" min={FROM} max={TO + 15} step={1} value={range[1]} onChange={(e) => set([range[0], Math.max(Number(e.target.value), range[0])])} style={{ flex: 1 }} /> <span className="mono">{range[1]}</span></label>
      </fieldset>
      <svg viewBox="0 0 280 40" width="100%" height="40" role="img" aria-label={`${tx.hour} ${hourIso.slice(11, 16)}: ${shift.toFixed(1)} dB`} style={{ display: 'block' }}>
        <polyline points={curve.map(([h, v]) => `${cx(h)},${cy(v)}`).join(' ')} fill="none" stroke="currentColor" strokeOpacity={0.6} strokeWidth={1.2} />
        {KEY_HOURS.map((h) => <circle key={h} cx={cx(h)} cy={cy(keyShift(h))} r={2.2} fill="currentColor" />)}
        <line x1={cx(hour)} x2={cx(hour)} y1={2} y2={38} stroke={VOLUME_STOPS[2][1]} strokeWidth={1.5} />
      </svg>
      <p className="small muted" style={{ margin: '2px 0' }}>{tx.profile}</p>
      {look.fogPerDb
        ? <p className="small muted" style={{ margin: '2px 0' }}>{text(lang, 'map.roadClassEstimateNotA', { fogPerDb: look.fogPerDb })}</p>
        : relief?.enabled
        ? <p className="small muted" style={{ margin: '2px 0' }}>{soundReliefNote(lang === 'ro' ? 'ro' : 'en', relief)}</p>
        : <>
          <p className="small muted" style={{ margin: '2px 0' }}>{look.form === 'cloud' || look.form === 'cloud-flat' ? tx.cloudScale(look.cloudPerDb, look.cloudPeakFrom, look.cloudPeakX) : tx.scale(look.metresPerDb)}</p>
          {look.form === 'cloud' && <p className="small muted" style={{ margin: '2px 0' }}>{tx.decorative}</p>}
        </>}
    </section>
  );
}
