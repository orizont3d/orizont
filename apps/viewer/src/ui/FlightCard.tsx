// The flight card: on a click on a recorded flight, its public airline number (or "anonymous"), the day, its highest
// altitude, and a generic silhouette of its ADS-B category on a grey studio background, labelled as such; no
// silhouette when the category is missing.
import { useRef } from 'react';
import { FAMILY_LABEL, familyOf, silhouettePath } from '../core/aircraft-family';
import type { Lang } from '../core/types';
import { useDialog } from './use-dialog';
import { CloseButton } from './CloseButton';

import { text } from '../i18n';
interface Props { flight: { flight: string | null; kind: string; category: string | null; day: string; alt_max: number | null }; lang: Lang; onClose: () => void }

export function FlightCard({ flight, lang, onClose }: Props) {
  const close = useRef<HTMLButtonElement>(null);
  useDialog(close, onClose);
  const fam = familyOf(flight.category);
  const name = flight.kind === 'airline' && flight.flight ? flight.flight : (text(lang, 'map.anonymousFlight'));
  return (
    <section className="panel ride-panel profile-tool" role="dialog" aria-label={name}>
      <header className="ride-head"><strong>{name}</strong><CloseButton ref={close} label={text(lang, 'map.close')} onClose={onClose} className="icon-button" /></header>
      <p className="small mono">{flight.day} · {flight.alt_max !== null ? `${Math.round(flight.alt_max).toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US')} m` : '-'}</p>
      {fam && (
        <figure style={{ margin: 0 }}>
          <svg viewBox="0 0 100 100" width="160" height="160" role="img" aria-label={FAMILY_LABEL[lang][fam]} style={{ background: 'radial-gradient(#ececec, #b9b9b9)', borderRadius: 6 }}>
            <path d={silhouettePath(fam)} fill="#3a3d42" />
          </svg>
          <figcaption className="small">{FAMILY_LABEL[lang][fam]} · <span className="muted">{text(lang, 'map.genericSilhouetteOfTheAds')}</span></figcaption>
        </figure>
      )}
      <p className="small muted">ADS-B (adsb.lol)</p>
    </section>
  );
}
