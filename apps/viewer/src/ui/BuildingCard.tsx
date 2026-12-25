// The building card (points 29 and 83): what we know about the chosen building (core/building-card.ts), its height's
// source and level said plainly, a link to correct it in OpenStreetMap; Previous / Next go through the buildings in
// view from the keyboard (nearest the centre first), the name is read out politely. The building is lit on the map
// (map/building-pick.ts) while the card is open.
import { useEffect, useRef, type ReactNode } from 'react';
import type { Lang } from '../core/types';
import { cardRows, osmEditUrl, type BuildingProps } from '../core/building-card';
import { useDialog } from './use-dialog';
import { CloseButton } from './CloseButton';
import { FixOsmLinks } from './FixOsmLinks';
import { FIX_OSM_FLAG, FIX_OSM_UI } from '../core/fix-osm-flag';

import { catalogPair } from '../i18n';
interface Props {
  props: BuildingProps; at: [number, number]; index: number; count: number; lang: Lang; onPrev: () => void; onNext: () => void; onClose: () => void;
  /** The building's actions, in a row under the name. */
  actions?: ReactNode;
}

const T = catalogPair('buildingCard');

export function BuildingCard({ props, at, index, count, lang, onPrev, onNext, onClose, actions }: Props) {
  const t = T[lang];
  const close = useRef<HTMLButtonElement>(null);
  useDialog(close, onClose);
  const rows = cardRows(props, lang);
  const name = props.name || t.unnamed;
  // The arrow keys move through the buildings while the card has the focus.
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') onNext(); else if (e.key === 'ArrowLeft') onPrev(); };
    const el = close.current?.closest('section');
    el?.addEventListener('keydown', key);
    return () => el?.removeEventListener('keydown', key);
  }, [onNext, onPrev]);
  return (
    <section className="panel ride-panel profile-tool building-card" role="dialog" aria-label={`${t.title}: ${name}`}>
      <header className="ride-head"><strong aria-live="polite">{name}</strong><CloseButton ref={close} label={t.close} onClose={onClose} className="icon-button" /></header>
      {actions}
      <dl className="small" style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '2px 12px', margin: 0 }}>
        {rows.map(([k, v]) => <div key={k} style={{ display: 'contents' }}><dt className="muted">{k}</dt><dd style={{ margin: 0 }}>{v}</dd></div>)}
      </dl>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        {count > 1 && <>
          <button type="button" className="chip" onClick={onPrev}>{t.prev}</button>
          <button type="button" className="chip" onClick={onNext}>{t.next}</button>
          <span className="mono small">{index + 1} {t.of} {count}</span>
        </>}
      </div>
      {FIX_OSM_FLAG.enabled && FIX_OSM_UI.placement === 'card'
        ? <FixOsmLinks props={props as Record<string, unknown>} at={at} lang={lang} />
        : <p className="small" style={{ margin: 0 }}><a href={osmEditUrl(at[0], at[1])} target="_blank" rel="noreferrer">{t.fix}</a></p>}
    </section>
  );
}
