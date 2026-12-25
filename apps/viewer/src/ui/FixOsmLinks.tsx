// "Fix on OSM" on the building card. Plain links, nothing is sent from the app: iD on the exact OSM element and a new
// OSM note at the place. On a phone (the compact class, core/breakpoints.ts) the note comes first; an object not from
// OSM names its source and gets no OSM link.
import { useEffect, useState } from 'react';
import type { Lang } from '../core/types';
import { cardFix } from '../core/fix-osm';
import { FIX_OSM_UI } from '../core/fix-osm-flag';
import { media } from '../core/breakpoints';
import { catalogPair, formatMessage } from '../i18n';

const T = catalogPair('buildingCard');
// Block targets at least 44 px high; the colors are the theme's text and border (AA in every theme, like .chip).
const LINK = { minHeight: 44, display: 'inline-flex', alignItems: 'center', padding: '0 12px', textTransform: 'none', letterSpacing: 0, textDecoration: 'underline' } as const;

const narrowQuery = () => media('--compact');
function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(narrowQuery()).matches);
  useEffect(() => {
    const mq = typeof window !== 'undefined' ? window.matchMedia?.(narrowQuery()) : undefined;
    if (!mq) return;
    const on = () => setNarrow(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return narrow;
}

export function FixOsmLinks({ props, at, lang, phone }: { props: Record<string, unknown>; at: [number, number]; lang: Lang; phone?: boolean }) {
  const t = T[lang];
  const narrow = useNarrow();
  const isPhone = phone ?? narrow;
  const { origin, links } = cardFix(props, at, isPhone ? FIX_OSM_UI.phone : false);
  const said = origin.kind === 'osm' ? formatMessage(lang, t.osmFrom, { type: origin.type, id: String(origin.id) })
    : origin.kind === 'osm-place' ? formatMessage(lang, t.osmFromPlace, { via: origin.via })
    : origin.source ? formatMessage(lang, t.osmNotOsm, { source: origin.source }) : t.osmUnknown;
  return (
    <div className="fix-osm" role="group" aria-label={t.osmGroup}>
      <p className="small" style={{ margin: 0 }}>{said}</p>
      {links.length > 0 && <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        {links.map((l) => {
          const name = l.kind === 'note' ? t.osmNote : origin.kind === 'osm' ? t.osmEditor : t.osmEditorPlace;
          return <a key={l.kind} className="chip" data-fix={l.kind} href={l.href} target="_blank" rel="noreferrer" aria-label={`${name} ${t.newTab}`} style={LINK}>{name}</a>;
        })}
      </div>}
    </div>
  );
}
