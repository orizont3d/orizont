// The sun along the street: the place's straight streets from OSM (street-axes.json) and the days this year the
// sun sets or rises along each, from the real sun; "Show" puts a low camera in the street looking along it at that
// moment. A story from data: the dates are computed, the streets are OSM's.
import { useEffect, useMemo, useRef, useState } from 'react';
import { dataUrl } from '@orizont3d/data/data';
import { hengeTable, matchAxis, type HengeDay } from '../core/henge';
import type { Lang, Place } from '../core/types';
import { useDialog } from './use-dialog';
import { CloseButton } from './CloseButton';

import { catalogPair } from '../i18n';
interface Axis { name: string; bearing: number; length: number; a: [number, number]; b: [number, number] }
interface Props { place: Place; year: number; lang: Lang; onShow: (cam: { lng: number; lat: number; zoom: number; bearing: number; pitch: number }, t: string) => void; onClose: () => void }

const T = catalogPair('hengePanel');

const localTime = (d: Date, tz: string) => new Intl.DateTimeFormat('sv-SE', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(d).replace(' ', 'T');

export function HengePanel({ place, year, lang, onShow, onClose }: Props) {
  const t = T[lang];
  const close = useRef<HTMLButtonElement>(null);
  useDialog(close, onClose);
  const [axes, setAxes] = useState<Axis[] | null>(null);
  useEffect(() => {
    void fetch(dataUrl(`data/${place.id}/street-axes.json`)).then((r) => (r.ok ? r.json() : { axes: [] })).then((d: { axes: Axis[] }) => setAxes(d.axes)).catch(() => setAxes([]));
  }, [place.id]);
  const rows = useMemo(() => {
    if (!axes) return null;
    const [lng, lat] = place.center;
    const set = hengeTable(lat, lng, year, 'sunset'), rise = hengeTable(lat, lng, year, 'sunrise');
    return axes.slice(0, 120).map((ax) => ({ ax, days: [...matchAxis(set, ax.bearing, 'sunset'), ...matchAxis(rise, ax.bearing, 'sunrise')].sort((a, b) => a.date.localeCompare(b.date)) }))
      .filter((r) => r.days.length).slice(0, 40);
  }, [axes, place.center, year]);
  const show = (ax: Axis, d: HengeDay) => {
    // Sunset: stand at the street's east end looking west along it; sunrise: at its west end looking east.
    const from = d.kind === 'sunset' ? ax.a : ax.b, look = d.kind === 'sunset' ? ax.bearing : (ax.bearing + 180) % 360;
    onShow({ lng: from[0], lat: from[1], zoom: 17.6, bearing: look, pitch: 82 }, localTime(d.at, place.timezone));
  };
  return (
    <section className="panel ride-panel profile-tool" role="dialog" aria-label={t.title}>
      <header className="ride-head"><strong>{t.title}</strong><CloseButton ref={close} label={t.close} onClose={onClose} className="icon-button" /></header>
      <p className="small muted">{t.note}</p>
      {!rows ? <p className="small">{t.loading}</p> : !rows.length ? <p className="small">{t.none}</p> : (
        <ul className="henge-list" style={{ listStyle: 'none', padding: 0, maxHeight: '50vh', overflow: 'auto' }}>
          {rows.map(({ ax, days }) => (
            <li key={ax.name} style={{ marginBottom: 8 }}>
              <strong className="small">{ax.name}</strong> <small className="mono muted">{Math.round(ax.bearing)}° · {ax.length} m</small>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {days.map((d) => <button key={d.date + d.kind} type="button" className="chip" onClick={() => show(ax, d)} aria-label={`${t.show}: ${ax.name}, ${d.kind === 'sunset' ? t.set : t.rise} ${d.date}`}>{d.date.slice(5)} {d.kind === 'sunset' ? t.set : t.rise}</button>)}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
