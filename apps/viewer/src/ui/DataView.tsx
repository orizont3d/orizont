// The accessible data view: the complete representation of every active layer as a table, full screen,
// with search, sorting, pagination and CSV. Not an annex to the map: the same information, another form.
import { fromPlaceKeys } from '../core/export-mark';
import './DataView.styles.css';
import { Swatch } from './Swatch';
import { Chart } from './Chart';
import { swatchKind } from './swatch-kind';
import { X } from 'lucide-react';
import type { Manifest } from '@orizont3d/data/manifest';
import type { OdModule, Row } from '../core/module';
import type { Lang, Place, Theme } from '../core/types';
import { DataTable } from './DataTable';
import { EmptyState } from './EmptyState';
import { statText } from './format';
import { guardStats, unreadView } from '../core/view-count';
import { describeView } from '../core/describe-view';
import { gateModules } from '../core/licence/outputs';
import { outputProfileOf } from '@orizont3d/core/licence/output-gate';
import { PROFILE } from '../core/profile';

import { catalogPair } from '../i18n';
interface Props {
  active: OdModule[];
  rows: Record<string, Row[]>;
  place: Place;
  theme: Theme;
  lang: Lang;
  manifest: Manifest | null;
  summary: string;
  /** Each layer's description in words above its table. */
  describe?: boolean;
  /** Opens the sky dialog at a spot (modules with skyFromCells). */
  onSky?: (lng: number, lat: number) => void;
  onClose: () => void;
}

const T = catalogPair('dataView');

export function DataView({ active, rows, place, theme, lang, manifest, summary, describe = false, onSky, onClose }: Props) {
  const t = T[lang];
  return (
    <section id="lista" className="data-view" aria-labelledby="date-titlu" tabIndex={-1}>
      <div className="data-view-head">
        <div>
          <span className="eyebrow">{t.title}</span>
          <h2 id="date-titlu">{place.name[lang]}</h2>
          <p className="muted">{t.sub}</p>
          <p aria-live="polite" className="visually-hidden">{summary}</p>
        </div>
        <button type="button" className="chip" onClick={onClose}><X size={13} strokeWidth={1.5} aria-hidden="true" /> {t.close}</button>
      </div>
      {active.length === 0 && <EmptyState title={t.emptyTitle} hint={t.empty} action={{ label: t.close, onClick: onClose }} />}
      {active.map((mod) => {
        const r = rows[mod.id] ?? [];
        const total = manifest?.[mod.requires[0]];
        // Null over wrong: nothing counted in view while the place has the data is "not known yet", not 0.
        const unread = unreadView(r.length, total?.count);
        const stats = guardStats(mod.stats(r), unread);
        return (
          <article key={mod.id} className="data-module" aria-labelledby={`dv-${mod.id}`}>
            <h3 id={`dv-${mod.id}`}>{mod.title[lang]}</h3>
            <p className="question">{mod.question[lang]}</p>
            {manifest?.[mod.requires[0]]?.series?.map((sr) => <Chart key={sr.id} series={sr} lang={lang} />)}
            <ul className="legend">
              {mod.legend(theme, undefined, place).map((l) => <li key={l.color + l.label.en}><Swatch color={l.color} kind={swatchKind(l, mod.layers(theme))} />{l.label[lang]}</li>)}
            </ul>
            <dl className="stats">
              {total && !mod.headline && <div><dt>{t.city}</dt><dd className="mono">{total.count.toLocaleString(lang)}</dd></div>}
              {(() => { const h = total && mod.headline ? mod.headline(total) : null; return h && <div><dt>{t.city}: {h.label[lang]}</dt><dd className="mono">{statText(h, lang)}</dd></div>; })()}
              {stats.map((s) => <div key={s.label.en}><dt>{s.label[lang]}</dt><dd className="mono">{statText(s, lang)}</dd></div>)}
            </dl>
            {!unread && <p className="insight">{mod.story(stats, place, lang)}</p>}
            {describe && <p className="insight describe-view">{describeView({ mod, rows: r, place, lang, total: total ?? null })}</p>}
            <DataTable spec={mod.listView(r, lang)} lang={lang} fileName={`${place.id}-${mod.id}`} gate={gateModules([mod], place, outputProfileOf(PROFILE), 'data')} sources={fromPlaceKeys(place, mod.credits(place))} onSky={mod.skyFromCells ? onSky : undefined} />
          </article>
        );
      })}
      <h3>{t.credits}</h3>
      <ul className="credits">
        {Object.entries(place.credits).map(([key, c]) => <li key={key}>{c.url ? <a href={c.url}>{c.text}</a> : c.text} <span className="mono small muted">({c.license})</span></li>)}
        <li><a href="THIRD-PARTY-LICENSES.txt">{t.licenses}</a></li>
      </ul>
    </section>
  );
}
