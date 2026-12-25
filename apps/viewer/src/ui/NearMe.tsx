import { useRef, useState } from 'react';
import { LocateFixed } from 'lucide-react';
import { formatNumber } from '../i18n';
import type { Lang, Place } from '../core/types';

export const NEAR_TEXT = {
  en: { button: 'Near me', finding: 'Finding where you are...', denied: 'Location not allowed: pick a place from the list.', unavailable: 'Your location is not available: pick a place from the list.', nearest: (name: string, km: string) => `Nearest place with map stories: ${name}, about ${km} km away.` },
  ro: { button: 'Lângă mine', finding: 'Caut unde ești...', denied: 'Locația nu este permisă: alege un loc din listă.', unavailable: 'Locația ta nu este disponibilă: alege un loc din listă.', nearest: (name: string, km: string) => `Cel mai apropiat loc cu povești pe hartă: ${name}, la aproximativ ${km} km.` },
};

/** Great-circle distance in km (haversine, mean Earth radius 6371 km). */
export function kmBetween(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** The place whose centre is nearest to the point, with its distance; null for an empty list. */
export function nearestPlace(places: readonly Place[], lat: number, lon: number): { place: Place; km: number } | null {
  let best: { place: Place; km: number } | null = null;
  for (const p of places) {
    const km = kmBetween(lat, lon, p.center[1], p.center[0]);
    if (!best || km < best.km) best = { place: p, km };
  }
  return best;
}

interface Props {
  lang: Lang;
  places: readonly Place[];
  /** The nearest place's card opens, as a click on that place does; `from` is this button (the focus comes back to it). */
  onPlace: (id: string, from: HTMLElement | null) => void;
  /** With the `loc` flag: the point itself opens (the same as a click on the globe there); returns false to fall back. */
  onPoint?: (lat: number, lon: number) => boolean;
}

type Status = { kind: 'idle' } | { kind: 'finding' } | { kind: 'error'; text: string } | { kind: 'done'; text: string };

export function NearMe({ lang, places, onPlace, onPoint }: Props) {
  const t = NEAR_TEXT[lang];
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const button = useRef<HTMLButtonElement>(null);
  const geo = typeof navigator !== 'undefined' ? navigator.geolocation : undefined;
  const ask = () => {
    if (!geo) { setStatus({ kind: 'error', text: t.unavailable }); return; }
    setStatus({ kind: 'finding' });
    geo.getCurrentPosition(
      (pos) => {
        const { latitude: lat, longitude: lon } = pos.coords;
        if (onPoint?.(lat, lon)) { setStatus({ kind: 'idle' }); return; }
        const near = nearestPlace(places, lat, lon);
        if (!near) { setStatus({ kind: 'error', text: t.unavailable }); return; }
        setStatus({ kind: 'done', text: t.nearest(near.place.name[lang], formatNumber(lang, Math.round(near.km))) });
        onPlace(near.place.id, button.current);
      },
      (err) => setStatus({ kind: 'error', text: err.code === 1 ? t.denied : t.unavailable }),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 0 },
    );
  };
  const line = status.kind === 'finding' ? t.finding : status.kind === 'error' || status.kind === 'done' ? status.text : '';
  return (
    <div className="home-near">
      <button ref={button} type="button" className="chip home-near-button" onClick={ask} aria-busy={status.kind === 'finding'}>
        <LocateFixed size={16} strokeWidth={1.5} aria-hidden="true" /> {t.button}
      </button>
      <p className="small home-near-status" role="status" aria-live="polite">{line}</p>
    </div>
  );
}
