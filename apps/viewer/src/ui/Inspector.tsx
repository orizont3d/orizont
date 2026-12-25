// The layer inspector, in a fixed order: question, legend, numbers (CITY / VIEW), explanation, table, source.
// A generic renderer over the OdModule contract: nothing here knows a particular layer.
import './inspector.css';
import { lazy, Suspense } from 'react';
import { LocateFixed, Table2 } from 'lucide-react';
import type { SubunitValue } from '../core/subunits';
import { rankSeries } from '../core/chart-forms';
import type { Story } from '../core/stories';
import { dataDay, sourceDate, sourceDateText, type LayerManifest } from '@orizont3d/data/manifest';
import type { OdModule, Row } from '../core/module';
import { statText } from './format';
import type { Lang, Place, Theme } from '../core/types';
const DataTable = lazy(() => import('./DataTable').then((m) => ({ default: m.DataTable })));
const FullList = lazy(() => import('./FullList').then((m) => ({ default: m.FullList })));
import { Swatch } from './Swatch';
import { Chart } from './Chart';
import { DistributionBar } from './DistributionBar';
import { swatchKind } from './swatch-kind';
import { creditNotice, PROFILE } from '../core/profile';
import { gateModules } from '../core/licence/outputs';
import { outputProfileOf } from '@orizont3d/core/licence/output-gate';
import { provenance } from '../core/provenance';
import { contrast } from '../core/color';
import { fxOf } from '../core/fx';
import { certaintyOf } from '../core/uncertainty';
import { legendSource } from '../core/legend-card';
import { LegendCard } from './LegendCard';
import { CascadeNote } from './CascadeNote';
import { FloorsApartButton } from './FloorsApartButton';
import { CERTAINTY_STEPS, CERTAINTY_TEXT, certaintyStep } from '../core/certainty';
import { guardStats, unreadView } from '../core/view-count';

import { text, catalogPair } from '../i18n';
// Uncertainty as transparency: the legend says why the layer is drawn less opaque.
const REASON = {
  ro: { A: 'date deschise', B: 'date pentru uz necomercial', C: 'date prin API, după termenii lor', D: 'licența încă neconfirmată', estimated: 'un model, estimat' },
  en: { A: 'open data', B: 'non-commercial data', C: 'data through an API, on its terms', D: 'license not confirmed yet', estimated: 'a model, estimated' },
};
const UNCERTAIN = {
  ro: (r: keyof typeof REASON.ro, pct: number) => `Transparența spune cât de sigure sunt datele: ${REASON.ro[r]}, desenat la ${pct}%.`,
  en: (r: keyof typeof REASON.en, pct: number) => `Transparency tells how certain the data is: ${REASON.en[r]}, drawn at ${pct}%.`,
};
// The relief recipe's thumbnails (N10): only the Relief layer has one, so it loads with it.
const RecipeStrip = lazy(() => import('./RecipeStrip').then((m) => ({ default: m.RecipeStrip })));
const KnotPanel = lazy(() => import('./KnotPanel'));

interface Props {
  mod: OdModule;
  tabs: OdModule[];
  rows: Row[];
  place: Place;
  theme: Theme;
  lang: Lang;
  total?: LayerManifest;
  /** The module's metric per neighbourhood, best first (exact, city-wide). */
  ranking?: SubunitValue[];
  /** Form 3: the module's two moments per neighbourhood (mod.slope), from subunits-stats.json. */
  slope?: import('@orizont3d/data/manifest').Series | null;
  /** Every neighbourhood's numbers for the module, as a table (null: none). */
  unitTable?: import('../core/module').ListViewSpec | null;
  /** Opens the statistics for a picked or drawn area. */
  onAreaStats?: () => void;
  /** The neighbourhood areas are approximate (OSM points, Voronoi). */
  approxUnits?: boolean;
  onFly?: (lonlat: [number, number]) => void;
  /** Current sub-view of the module, and the change handler. */
  variant?: string;
  onVariant?: (id: string, variant: string) => void;
  /** The hour shown on the map, for the cursor on hourly charts. */
  hour?: number;
  /** The story shown, for its reading guide and its honest 'what next'. */
  story?: Story;
  /** A live result of the module (the viewshed from the chosen point), read out as it arrives. */
  live?: string;
  /** The sun of the hour shown (degrees), for a module's recipe strip. */
  sun?: { azimuth: number; altitude: number };
  /** Two epochs side by side (N14), and the handler (undefined = one map again). */
  split?: [number, number];
  onSplit?: (split: [number, number] | undefined) => void;
  /** A cell picked on the map (null: none) and the handler that opens the sky dialog at a spot (modules with
   * skyFromCells). */
  pickedCell?: { id: string; lng: number; lat: number } | null;
  onSky?: (lng: number, lat: number) => void;
  onInspect: (id: string) => void;
  onViewTable: () => void;
}

const T = catalogPair('inspector');

/** Black or white text, whichever reads better on a segment colour (WCAG relative luminance). */
function readableOn(hex: string): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return '#040e14';
  return contrast(hex, '#000000') >= contrast(hex, '#ffffff') ? '#040e14' : '#ffffff';
}

export function Inspector({ mod, tabs, rows, place, theme, lang, total, ranking = [], slope, unitTable, onAreaStats, approxUnits, onFly, variant, onVariant, hour, story, live, sun, split, onSplit, pickedCell, onSky, onInspect, onViewTable }: Props) {
  const t = T[lang];
  // Nothing counted in view while the place has the data: still loading, or too far out (null over wrong, not a 0).
  const unread = unreadView(rows.length, total?.count);
  // A layer that is not counted (Sight) has its own city card, or none, and its stats all in the list below.
  const headline = total && mod.headline ? mod.headline(total) : null;
  const shownCards = mod.counted === false ? 0 : total ? 1 : 2;
  const stats = guardStats(mod.stats(rows, variant), unread);
  const layers = mod.layers(theme, variant);
  const certainty = certaintyOf(mod, place, fxOf(theme).uncertainty);
  const distribution = mod.distribution?.(rows, theme, lang) ?? [];
  const distTotal = Math.max(1, distribution.reduce((a, d) => a + d.value, 0));
  const gradient = mod.gradient?.(theme);
  // Data state: available / partial (a 'with_*_pct' stat under 100) / missing (nothing in this place) / in view only.
  const pcts = total ? Object.entries(total.stats).filter(([k, v]) => k.startsWith('with_') && k.endsWith('_pct') && typeof v === 'number').map(([, v]) => v as number) : [];
  const knownPct = pcts.length ? Math.round(Math.min(...pcts)) : null;
  const dataState: 'available' | 'partial' | 'missing' | 'computed' = !total ? 'computed' : total.count === 0 ? 'missing' : knownPct !== null && knownPct < 100 ? 'partial' : 'available';
  const credits = mod.credits(place).map((k) => place.credits[k]).filter(Boolean);
  return (
    <aside className="panel inspector" aria-labelledby={`insp-${mod.id}`}>
      {tabs.length > 1 && (
        <div className="tabs" role="tablist" aria-label={t.data}>
          {tabs.map((m) => (
            <button key={m.id} type="button" role="tab" aria-selected={m.id === mod.id} className={m.id === mod.id ? 'is-active' : ''} onClick={() => onInspect(m.id)}>{m.title[lang]}</button>
          ))}
        </div>
      )}
      <nav className="inspector-nav" aria-label={t.sections}>
        {([['legend', t.legend], ['numbers', t.numbers], ['data', t.data], ['source', t.source]] as const).map(([id, label]) => (
          <a key={id} href={`#insp-${mod.id}-${id}`} onClick={(e) => { e.preventDefault(); document.getElementById(`insp-${mod.id}-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>{label}</a>
        ))}
      </nav>
      <div className="inspector-body">
        <h2 id={`insp-${mod.id}`}>{mod.title[lang]}</h2>
        <span className="eyebrow">{t.question}</span>
        <p className="question">{mod.question[lang]}</p>

        {mod.variants && onVariant && (
          <>
            <span className="eyebrow">{t.subview}</span>
            <div className="segmented variants" role="group" aria-label={t.subview}>
              {mod.variants.map((v) => (
                <button key={v.id} type="button" className={(variant ?? mod.variants![0].id) === v.id ? 'is-active' : ''} aria-pressed={(variant ?? mod.variants![0].id) === v.id} onClick={() => onVariant(mod.id, v.id)}>{v.label[lang]}</button>
              ))}
            </div>
          </>
        )}

        {mod.effect === 'indoor' && <FloorsApartButton lang={lang} />}

        {mod.pickList && onVariant && (() => {
          // The click's choice from the keyboard (a line of the network, say).
          const opts = mod.pickList(rows, lang);
          return opts.length ? (
            <label className="small">{text(lang, 'map.bringForward')}{' '}
              <select value={variant && mod.pick?.picked(variant) ? variant : ''} onChange={(e) => onVariant(mod.id, e.target.value)}>
                <option value="">{text(lang, 'map.all')}</option>
                {opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
          ) : null;
        })()}

        {story?.howToRead?.length ? (
          <>
            <span className="eyebrow">{t.howToRead}</span>
            <ul className="how-to-read">{story.howToRead.map((h) => <li key={h.en}>{h[lang]}</li>)}</ul>
          </>
        ) : null}

        <span className="eyebrow" id={`insp-${mod.id}-legend`}>{t.legend}</span>
        <LegendCard id={`insp-${mod.id}-card`} title={variant && mod.variants ? (mod.variants.find((v) => v.id === variant)?.label[lang] ?? mod.title[lang]) : mod.title[lang]}
          source={legendSource(mod.credits(place).map((k) => place.credits[k]), dataDay(total, lang))} lang={lang} gradient={gradient ?? undefined}>
          <ul className="legend" aria-label={t.legend}>
            {mod.legend(theme, variant, place).map((l) => (
              <li key={l.color + l.label.en}><Swatch color={l.color} kind={swatchKind(l, layers)} />{l.label[lang]}</li>
            ))}
          </ul>
        </LegendCard>
        <CascadeNote mod={mod} place={place} lang={lang} />
        {certainty.reason && (
          <p className="small muted">{UNCERTAIN[lang](certainty.reason, Math.round(certainty.k * 100))}</p>
        )}

        <div className="metrics" id={`insp-${mod.id}-numbers`}>
          {total && !mod.headline && (
            <div>
              <span className="eyebrow">{t.city}</span>
              <strong className="mono">{total.count.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US')}</strong>
              <small>{t.total}</small>
            </div>
          )}
          {headline && (
            <div>
              <span className="eyebrow">{t.city}</span>
              <strong className="mono">{typeof headline.value === 'number' ? headline.value.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US') : headline.value}{headline.unit ? <span className="unit">{headline.unit}</span> : null}</strong>
              <small>{headline.label[lang]}</small>
            </div>
          )}
          {mod.counted !== false && stats.slice(0, total ? 1 : 2).map((s) => (
            <div key={s.label.en}>
              <span className="eyebrow">{t.view}</span>
              <strong className="mono">{s.value === null ? '-' : typeof s.value === 'number' ? s.value.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US') : s.value}{s.unit && s.value !== null ? <span className="unit">{s.unit}</span> : null}</strong>
              <small>{s.label[lang]}</small>
            </div>
          ))}
        </div>
        {distribution.length > 0 && (
          <div className="distribution">
            <DistributionBar parts={distribution} readableOn={readableOn} />
            <ul className="distribution-keys">
              {distribution.map((d) => <li key={d.label}><span className="swatch" style={{ background: d.color }} aria-hidden="true" />{d.label} <b className="mono">{Math.round((100 * d.value) / distTotal)}%</b></li>)}
            </ul>
          </div>
        )}
        {stats.length > shownCards && (
          <dl className="stats">
            {stats.slice(shownCards).map((s) => (
              <div key={s.label.en}><dt>{s.label[lang]}</dt><dd className="mono">{statText(s, lang)}</dd></div>
            ))}
          </dl>
        )}
        <p className="mono small muted">{t.view}: {unread ? t.unread : t.approx}</p>

        {total?.series?.map((sr) => <Chart key={sr.id} series={sr} lang={lang} hour={sr.kind === 'hours' ? hour : undefined} />)}

        {mod.epochs && onSplit && (() => {
          const vals = mod.epochs.values;
          const a = split?.[0] ?? vals[Math.max(0, vals.length - 3)], b = split?.[1] ?? vals[vals.length - 1];
          const set = (x: number, y: number) => onSplit(x === y ? undefined : x < y ? [x, y] : [y, x]);
          return (
            <>
              <span className="eyebrow">{t.compare}</span>
              <div className="split-control" role="group" aria-label={t.compare}>
                <label>{t.left} <select value={a} onChange={(e) => set(Number(e.target.value), b)}>{vals.map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
                <label>{t.right} <select value={b} onChange={(e) => set(a, Number(e.target.value))}>{vals.map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
                <button type="button" className="text-button" aria-pressed={!!split} onClick={() => onSplit(split ? undefined : [a, b])}>{split ? t.splitOff : t.splitOn}</button>
              </div>
            </>
          );
        })()}

        {mod.recipe && <Suspense fallback={null}><RecipeStrip recipe={mod.recipe} place={place} theme={theme} lang={lang} sun={sun ?? { azimuth: 315, altitude: 45 }} exaggeration={mod.terrain} /></Suspense>}

        {mod.notice && <div className="simulation-note" role="note" aria-label={text(lang, 'map.whatThisLayerDoesNot')}><p className="small">{mod.notice[lang]}</p></div>}

        <span className="eyebrow">{t.insight}</span>
        {!unread && <p className="insight">{mod.story(stats, place, lang, variant)}</p>}
        {live && <p className="small live-note" role="status">{live}</p>}

        {mod.knots && place.sources[mod.knots.source] && <Suspense fallback={null}><KnotPanel place={place} kinds={mod.knots.kinds} source={mod.knots.source} lang={lang} onFly={onFly} /></Suspense>}

        {ranking.some((r) => r.value !== null) && mod.subunit && (
          <>
            <span className="eyebrow">{t.byUnit} · {mod.subunit.label[lang]}</span>
            <ol className="ranking">
              {ranking.filter((r) => r.value !== null).slice(0, 5).map((r, i) => (
                <li key={r.id}>
                  <span className="mono rank">{String(i + 1).padStart(2, '0')}</span>
                  <span className="name">{r.name}</span>
                  <span className="mono value">{r.text}</span>
                  {onFly && <button type="button" className="icon-button" aria-label={`${t.fly} ${r.name}`} onClick={() => onFly(r.label)}><LocateFixed size={12} strokeWidth={1.5} aria-hidden="true" /></button>}
                </li>
              ))}
            </ol>
            {/* Form 1-2 of the chart study: every neighbourhood sorted, from zero both ways for a change. */}
            {(() => { const s = rankSeries(`rank-${mod.id}`, ranking, mod.subunit.label, mod.subunit.unit, !!mod.subunit.signed); return s && s.x.length > 5 ? <Chart series={s} lang={lang} /> : null; })()}
            <p className="mono small muted">{approxUnits ? t.approxUnits : t.exact}</p>
          </>
        )}

        {slope && <Chart series={slope} lang={lang} />}

        {unitTable && (
          <>
            <span className="eyebrow">{unitTable.caption[lang]}</span>
            <Suspense fallback={null}><DataTable spec={unitTable} lang={lang} fileName={`${place.id}-${mod.id}-cartiere`} gate={gateModules([mod], place, outputProfileOf(PROFILE), 'data')} /></Suspense>
            <p className="mono small muted">{approxUnits ? t.approxUnits : t.exact}</p>
            {onAreaStats && <button type="button" className="chip" onClick={onAreaStats}>{text(lang, 'map.statisticsForAnAreaNeighborhood')}</button>}
          </>
        )}

        {story?.next && (
          <>
            <span className="eyebrow">{t.next}</span>
            <p className="next-note">{story.next[lang]}</p>
          </>
        )}

        {mod.skyFromCells && onSky && (
          <div className="sky-cell" role="group" aria-label={t.sky}>
            <span className="eyebrow">{t.cell}</span>
            {pickedCell
              ? <p className="small"><span className="mono">{pickedCell.id}</span> <button type="button" className="primary-action" onClick={() => onSky(pickedCell.lng, pickedCell.lat)}>{t.sky}</button></p>
              : <p className="small muted">{t.noCell}</p>}
          </div>
        )}

        <span className="eyebrow" id={`insp-${mod.id}-data`}>{t.data}</span>
        <Suspense fallback={null}><DataTable spec={mod.listView(rows, lang)} lang={lang} compact onSky={mod.skyFromCells ? onSky : undefined} /></Suspense>
        {mod.fullList && place.sources[mod.requires[0]] && <Suspense fallback={null}><FullList mod={mod} sourceUrl={place.sources[mod.requires[0]].url} lang={lang} fileName={`${place.id}-${mod.id}-lista`} /></Suspense>}
        <button type="button" className="primary-action" onClick={onViewTable}><Table2 size={14} strokeWidth={1.5} aria-hidden="true" /> {t.table}</button>

        <span className="eyebrow" id={`insp-${mod.id}-source`}>{t.source}</span>
        {mod.simulation && (
          <div className="simulation-note" role="note" aria-label={t.model}>
            <strong>{t.model}</strong>
            {mod.simulation[lang].map((line) => <p key={line} className="small">{line}</p>)}
          </div>
        )}
        {/* How certain, on four steps (element 12): shown only below "near certain". */}
        {certaintyStep(mod) !== 'near' && (
          <div className="certainty-scale" role="group" aria-labelledby={`insp-${mod.id}-cert`}>
            <span className="eyebrow" id={`insp-${mod.id}-cert`}>{t.certainty}</span>
            <ol>
              {CERTAINTY_STEPS.map((st, i) => {
                const on = st === certaintyStep(mod);
                return (
                  <li key={st} className={on ? 'is-current' : ''} aria-current={on ? 'true' : undefined}>
                    <i style={{ opacity: 1 - i * 0.22 }} aria-hidden="true" />
                    <span>{CERTAINTY_TEXT[lang][st][0]}</span>{on && <small className="muted"> · {CERTAINTY_TEXT[lang][st][1]}</small>}
                  </li>
                );
              })}
            </ol>
          </div>
        )}
        <p className="data-state"><span className={`state-chip is-${dataState}`}>{t.states[dataState]}</span>{knownPct !== null && dataState === 'partial' && <small className="mono muted"> {knownPct}% {t.known}</small>}</p>
        {(() => {
          const pv = provenance(mod, place, lang, null, knownPct ?? null), sd = sourceDate(total, lang);
          return (
            <dl className="provenance-card">
              <dt>{t.tier}</dt><dd><span className={`badge tier-${pv.tier}`}>{pv.sources.find((x) => x.tier === pv.tier)?.tierLabel ?? pv.tier}</span></dd>
              {sd && <><dt>{sd.kind === 'plain' ? t.updated : t.dateLabel}</dt><dd className="mono">{sd.kind === 'plain' ? sd.iso : sourceDateText(sd, lang)}</dd></>}
              {pv.knownPct !== null && <><dt>{t.knownShort}</dt><dd className="mono">{pv.knownPct}%</dd></>}
              {pv.limits && <><dt>{t.limits}</dt><dd>{pv.limits}</dd></>}
            </dl>
          );
        })()}
        <ul className="credits">
          {credits.map((c) => {
            const notice = creditNotice(c, lang);
            return <li key={c.text}>{c.url ? <a href={c.url}>{c.text}</a> : c.text} <span className="mono small muted">({c.license})</span>{notice && <span className="badge credit-notice">{notice}</span>}</li>;
          })}
          {(() => { const sd = sourceDate(total, lang); return sd && <li className="mono small muted">{sd.kind === 'plain' ? `${t.updated} ${sd.iso}` : sourceDateText(sd, lang)}</li>; })()}
        </ul>
      </div>
    </aside>
  );
}
