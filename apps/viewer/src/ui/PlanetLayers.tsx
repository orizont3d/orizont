import type { Lang } from '../core/types';
import { PLANET_TEXT, type PlanetRow } from '../core/layer-cascade/planet';
import { NoData } from './NoData';

export function PlanetLayers({ rows, lang }: { rows: PlanetRow[]; lang: Lang }) {
  const t = PLANET_TEXT[lang];
  return (
    <ul className="cascade-list planet-layers" aria-label={t.layers}>
      {rows.map((r) => (
        <li key={r.layer} className={`layer-row cascade-row is-${r.state === 'missing' ? 'unavailable' : 'global'}`} data-state={r.state}>
          <span className="cascade-name">{r.title}</span>
          <small className="mono source-tag">{r.tag.toUpperCase()}</small>
          {r.state === 'missing'
            ? <small className="layer-note" role="note"><NoData lang={lang} why={r.why ?? undefined} source={r.looked ?? undefined} /></small>
            : (
              <small className="layer-note">
                {r.line}
                {r.pending ? <><br />{r.pending}</> : null}
                {r.heights.length ? <><br />{t.heights}: {r.heights.join('; ')}</> : null}
              </small>
            )}
        </li>
      ))}
    </ul>
  );
}

/** The credits of the layers shown: the exact citation, the licence and the level, one row per source. */
export function PlanetCredits({ credits, lang }: { credits: { source: string; license: string; tier: string; url: string | null; details?: string[] }[]; lang: Lang }) {
  const t = PLANET_TEXT[lang];
  if (!credits.length) return null;
  return (
    <ul className="cascade-note small planet-credits" aria-label={t.credits}>
      {credits.map((c) => (
        <li key={c.source}>
          <span className="cascade-credit">{t.source}: {c.url ? <a href={c.url} rel="noopener noreferrer">{c.source}</a> : c.source}. {t.licence}: {c.license} ({t.tier} {c.tier}).</span>
          {c.details?.length ? <ul className="planet-credit-sources">{c.details.map((d) => <li key={d}>{d}</li>)}</ul> : null}
        </li>
      ))}
    </ul>
  );
}
