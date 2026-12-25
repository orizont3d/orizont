// The regional analysis page: choose the level, the units, 1-4 indicators and the year; get the table first (the
// complete equivalent of every other form), then the choropleth. Its own route, `?regional=1`
// (core/regional/route.ts), off without it. PROVISIONAL: only tier A sources are compared ("A?" only as a marked
// preview with &pending=1), the same year for every unit, no rank, no composite index, neutral colors, groups only in
// the link. The map is SVG from data/ro/regional/shapes-<level>.json: no basemap, no GPU.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import './RegionalView.styles.css';
import { dataUrl } from '@orizont3d/data/data';
import { indexById, type Level, type LevelFile, type RegionalCatalog, type RegionalIndicator, type UnitsFile, type Value } from '../core/regional/aggregate';
import { fitsYear, levelsFor, MAX_INDICATORS, profileHref, settle, TABS, usable, writeRegional, yearsOf, type RegionalState, type Tab } from '../core/regional/route';
import { PROFILE } from '../core/profile';
import { synthesis } from '../core/regional/synthesis';
import { chartSources, citation, csvAll } from '../core/regional/export';
import { UnitCombobox } from './UnitCombobox';
import { CHANGE_PAIRS, ChangeTable, ScatterChart, SmallMultiples, StripChart } from './RegionalCharts';
import {
  boundaryNotes, CLASS_TEXT, csvOf, formatValue, LEVEL_TEXT, levelNote, levelTierMark, mapModel, MAUP_NOTE, NULL_TEXT, rows as buildRows, selectionTotal, SIZE_TEXT, UNIT_TEXT, type Row,
} from '../core/regional/view';
import { colorOf } from '../core/choropleth/paint';
import { outlineFor, ATTRIBUTION } from '../core/choropleth/ramps';

type L = 'ro' | 'en';
export interface Shapes { viewBox: [number, number, number, number]; paths: Record<string, string> }

const T = {
  ro: {
    title: 'Analize regionale', skip: 'Sari la tabel', draft: 'Schiță provizorie: regulile de comparație așteaptă deciziile ei.', choose: 'Alegere',
    level: 'Nivel', year: 'An', indicators: (n: number) => `Indicatorii (cel mult ${n})`, filter: 'Filtru pe UAT-uri', none: 'toate',
    type: 'tipul', size: 'mărimea (2021)', deg: 'gradul de urbanizare', county: 'județul', units: 'Unități', search: 'Caută o unitate', pick: 'Adaugă',
    remove: 'Scoate', all: 'Toate unitățile nivelului', clear: 'Toate unitățile', tabs: 'Formă', table: 'Tabel', map: 'Hartă', unit: 'Unitate', inCounty: 'Județ',
    noData: 'fără date', of: (n: number, m: number) => `${n} din ${m} unități au date`, sort: 'Sortează după', csv: 'Descarcă CSV (datele afișate)',
    prev: 'Înapoi', next: 'Înainte', rows: 'rânduri', notes: 'Definiții și surse', tier: 'nivelul sursei', diff: 'definiții diferite',
    pending: 'Previzualizare: sursa e „A?” (licență neconfirmată, tratată B). Nu intră în comparații până nu o confirmă ea.',
    pendingTag: 'A? previzualizare', unusable: 'sursa nu e de nivel A', otherYear: 'alt an', total: 'Totalul unităților alese', totalNote: 'după regula fiecărui indicator: sumă, raportul sumelor sau cotă; nimic mediat',
    blockedCount: 'Un număr absolut nu se pune pe hartă coropletă (ar arăta ca o densitate). Vezi tabelul sau alege o rată, o densitate sau o cotă.',
    blockedClass: 'Clasa se citește în tabel; peste UAT, alege cotele pe clasă.', mapOf: 'Hartă', legend: 'Legendă', loadingMap: 'Se încarcă harta…',
    loading: 'Se încarcă datele…', failed: 'Datele analizelor regionale nu s-au putut citi.', noInd: 'Niciun indicator disponibil la acest nivel și an.',
    provisional: 'Deciziile provizorii', group: 'Numele grupului', yearNone: 'fără an (limite fixe)',
    sum: 'Pe scurt', csvAll: 'Descarcă CSV (toate datele nivelului)', cite: 'Citare', print: 'Tipărește / PDF', reportOf: 'Raport',
    tabNames: { table: 'Tabel', map: 'Hartă', strip: 'Bandă', multiples: 'Hărți mici', scatter: 'Dispersie', change: 'Schimbare', report: 'Raport A4' } as Record<Tab, string>,
    groupAll: (lv: string) => lv,
    prov: ['doar surse de nivel A în comparații', 'același an pentru toate unitățile', 'fără clasament și fără indice compus', 'culori neutre (fără bine / rău)', 'FUA: limite de nivel B, marcate, doar în varianta publică', 'grupurile doar în link'],
    profile: 'Orașul, pe scurt', outside: (n: number) => `${n} UAT-uri din FUA-uri; restul țării nu intră la acest nivel.`,
  },
  en: {
    title: 'Regional analysis', skip: 'Skip to the table', draft: 'Provisional draft: the comparison rules wait for decisions from the maintainer.', choose: 'The choice',
    level: 'Level', year: 'Year', indicators: (n: number) => `Indicators (at most ${n})`, filter: 'Filter on the units', none: 'all',
    type: 'type', size: 'size (2021)', deg: 'degree of urbanization', county: 'county', units: 'Units', search: 'Find a unit', pick: 'Add',
    remove: 'Remove', all: 'Every unit of the level', clear: 'All units', tabs: 'Form', table: 'Table', map: 'Map', unit: 'Unit', inCounty: 'County',
    noData: 'no data', of: (n: number, m: number) => `${n} of ${m} units have data`, sort: 'Sort by', csv: 'Download CSV (the data shown)',
    prev: 'Previous', next: 'Next', rows: 'rows', notes: 'Definitions and sources', tier: 'source tier', diff: 'different definitions',
    pending: 'Preview: the source is "A?" (license not confirmed, treated as B). It enters no comparison until the maintainer confirms it.',
    pendingTag: 'A? preview', unusable: 'the source is not tier A', otherYear: 'another year', total: 'Total of the units picked', totalNote: "by each indicator's rule: a sum, a ratio of sums or a share; nothing averaged",
    blockedCount: 'An absolute count is not painted on a choropleth (it would read as a density). See the table, or pick a rate, a density or a share.',
    blockedClass: 'The class is read in the table; above the unit level, pick the shares by class.', mapOf: 'Map', legend: 'Legend', loadingMap: 'Loading the map…',
    loading: 'Loading the data…', failed: 'The regional analysis data could not be read.', noInd: 'No indicator available at this level and year.',
    provisional: 'Provisional decisions', group: 'Group name', yearNone: 'no year (fixed boundaries)',
    sum: 'In short', csvAll: 'Download CSV (all the data of the level)', cite: 'Citation', print: 'Print / PDF', reportOf: 'Report',
    tabNames: { table: 'Table', map: 'Map', strip: 'Strip', multiples: 'Small multiples', scatter: 'Scatter', change: 'Change', report: 'A4 report' } as Record<Tab, string>,
    groupAll: (lv: string) => lv,
    prov: ['only tier A sources in comparisons', 'the same year for every unit', 'no ranking and no composite index', 'neutral colors (no good / bad)', 'FUA: tier B boundaries, marked, only in the public build', 'groups only in the link'],
    profile: 'The city at a glance', outside: (n: number) => `${n} units inside the FUAs; the rest of the country is not part of this level.`,
  },
};
const PAGE = 50;
const TYPES = ['municipiu (capitala)', 'municipiu resedinta de judet', 'municipiu', 'oras', 'comuna'];

const unitOf = (i: RegionalIndicator, lang: L) => UNIT_TEXT[i.unit]?.[lang] ?? i.unit;
const yearOf = (i: RegionalIndicator, lang: L) => i.period ?? (i.year === null ? T[lang].yearNone : String(i.year));

function ValueCell({ i, c, lang }: { i: RegionalIndicator; c: Row['cells'][string]; lang: L }) {
  const t = T[lang];
  if (c.value === null) return <td className="ra-gap"><strong>{t.noData}</strong>{c.reason ? `: ${NULL_TEXT[c.reason][lang]}` : ''}{c.coverage ? ` (${t.of(c.coverage[0], c.coverage[1])})` : ''}</td>;
  return <td className="ra-num">{formatValue(c.value, i, lang)}</td>;
}

export function RegionalMap({ shapes, i, rs, level, lang }: { shapes: Shapes; i: RegionalIndicator; rs: Row[]; level: Level; lang: L }) {
  const t = T[lang];
  const values = rs.map((r) => r.cells[i.id]?.value ?? null);
  const m = mapModel(i, values, lang);
  if (m.kind === 'blocked') return <p className="ra-note" role="note">{m.why === 'class' ? t.blockedClass : t.blockedCount}</p>;
  const shown = new Map(rs.map((r) => [r.code, r]));
  const title = `${t.mapOf}: ${i.label[lang]}, ${yearOf(i, lang)}, ${LEVEL_TEXT[level].on[lang]}`;
  const desc = m.kind === 'classes' ? m.legend.summary : m.note[lang];
  return (
    <figure className="ra-map">
      <svg viewBox={shapes.viewBox.join(' ')} role="img" aria-labelledby="ra-map-t ra-map-d" className="ra-svg">
        <title id="ra-map-t">{title}</title>
        <desc id="ra-map-d">{desc}</desc>
        {Object.entries(shapes.paths).map(([code, d]) => {
          const r = shown.get(code);
          const v = r ? (r.cells[i.id]?.value as Value) : undefined;
          const fill = !r ? 'var(--ra-outside)' : m.kind === 'classes' ? colorOf(m.legend, typeof v === 'number' ? v : null) : 'var(--ra-plain)';
          const nd = r && typeof v !== 'number';
          return <path key={code} d={d} fill={nd ? 'url(#ra-hatch)' : fill} stroke={m.kind === 'classes' && r && typeof v === 'number' ? outlineFor(fill).outline : 'var(--ra-line)'} strokeWidth={rs.length > 200 ? 0.3 : 0.8} vectorEffect="non-scaling-stroke" />;
        })}
        <defs>
          <pattern id="ra-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" fill="#bdbdbd" /><line x1="0" y1="0" x2="0" y2="6" stroke="#6b6b6b" strokeWidth="2" />
          </pattern>
        </defs>
      </svg>
      <figcaption>
        {m.kind === 'classes' ? (
          <>
            <p className="ra-small">{t.legend}: {i.label[lang]} ({unitOf(i, lang)}), {m.method[lang]}.</p>
            <ul className="ra-legend">
              {m.legend.classes.map((c) => <li key={c.index}><span className="ra-swatch" style={{ background: c.color, borderColor: outlineFor(c.color).outline }} aria-hidden="true" />{c.text} <span className="ra-small">({c.count})</span></li>)}
              <li><span className="ra-swatch ra-hatch" aria-hidden="true" />{t.noData} <span className="ra-small">({m.legend.noData.count})</span></li>
            </ul>
            <p className="ra-small">{ATTRIBUTION}</p>
          </>
        ) : (
          <>
            <p className="ra-small">{m.note[lang]}</p>
            <ul className="ra-values">{rs.map((r) => <li key={r.code}><strong>{r.name}</strong>: {r.cells[i.id]?.value === null ? t.noData : `${formatValue(r.cells[i.id].value, i, lang)} ${unitOf(i, lang)}`}</li>)}</ul>
          </>
        )}
      </figcaption>
    </figure>
  );
}

export interface ViewProps {
  cat: RegionalCatalog; level: LevelFile; units: UnitsFile | null; uat: LevelFile | null; shapes: Shapes | null;
  state: RegionalState; onChange: (s: RegionalState) => void;
}

export function RegionalAnalysisView({ cat, level, units, uat, shapes, state, onChange }: ViewProps) {
  const lang = state.lang;
  const t = T[lang];
  const by = indexById(cat);
  const set = (p: Partial<RegionalState>) => onChange(settle({ ...state, ...p }, cat));
  const rs = useMemo(() => buildRows(state, level, units), [state, level, units]);
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const [page, setPage] = useState(0);
  const sorted = useMemo(() => {
    if (!sort) return rs;
    const val = (r: Row) => (sort.key === 'name' ? r.name : r.cells[sort.key]?.value ?? null);
    return [...rs].sort((a, b) => {
      const x = val(a), y = val(b);
      if (x === null) return 1;
      if (y === null) return -1;
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), lang)) * sort.dir;
    });
  }, [rs, sort, lang]);
  const pages = Math.max(1, Math.ceil(sorted.length / PAGE));
  const shown = sorted.slice(page * PAGE, page * PAGE + PAGE);
  const inds = state.ind.map((id) => by[id]).filter(Boolean);
  const years = yearsOf(cat, state.level, state.pending);
  const total = units && uat && state.units.length ? selectionTotal(state, cat, uat, units) : null;
  const preview = inds.some((i) => !i.compare);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const onTabKey = (e: KeyboardEvent) => {
    const k = TABS.indexOf(state.tab);
    const n = e.key === 'ArrowRight' ? (k + 1) % TABS.length : e.key === 'ArrowLeft' ? (k - 1 + TABS.length) % TABS.length : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : -1;
    if (n < 0) return;
    e.preventDefault();
    set({ tab: TABS[n] });
    tabRefs.current[n]?.focus();
  };
  const parentName = new Map((units?.units ?? []).map((u) => [u.code, units?.names[u.county] ?? u.county]));
  const comboOptions = level.units.map((u) => ({ code: u.code, name: u.name, hint: state.level === 'uat' ? parentName.get(u.code) : undefined }));
  const download = () => {
    const blob = new Blob([csvOf(state, cat, sorted, lang)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `analize-regionale-${state.level}.csv`; a.click();
    URL.revokeObjectURL(a.href);
  };
  const of = level.units.length;
  const first = inds[0];
  const popLi = level.indicators['d00.population_2021'];
  const pop: Record<string, number | null> = popLi ? Object.fromEntries(Object.entries(popLi.values).map(([k, v]) => [k, typeof v === 'number' ? v : null])) : {};
  const groupText = state.groupName ?? LEVEL_TEXT[state.level].on[lang];
  const sentences = synthesis({ cat, rows: rs, ind: state.ind, lang, groupText, pop, focus: state.focus });
  const href = typeof location === 'undefined' ? '' : location.origin + location.pathname + writeRegional(state);
  const cite = citation(state, cat, level.generated, href, lang);
  const pair = CHANGE_PAIRS[0];
  const changeRows = useMemo(() => buildRows({ ...state, ind: [pair.from, pair.to] }, level, units), [state, level, units, pair]);
  const downloadAll = () => {
    const blob = new Blob([csvAll(state, cat, level)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `analize-regionale-${state.level}-toate.csv`; a.click();
    URL.revokeObjectURL(a.href);
  };
  const changeOk = [pair.from, pair.to].every((id) => by[id] && usable(by[id], state.level, state.pending));
  const levelTier = cat.level_tier?.[state.level] ?? null;
  const members = levelTier ? level.units.reduce((n, u) => n + u.members, 0) : null;
  const placeOf = new Map(level.units.filter((u) => u.place).map((u) => [u.code, u.place as string]));
  const rowName = (r: Row) => {
    const p = placeOf.get(r.code);
    return <th scope="row">{r.name}{p && <> <a className="ra-profile ra-small" href={profileHref(p, lang)}>{t.profile}<span className="ra-sr">: {r.name}</span></a></>}</th>;
  };
  return (
    <div className="regional" lang={lang}>
      <a className="ra-skip" href="#ra-table">{t.skip}</a>
      <header className="ra-head">
        <h1>{t.title}{state.groupName ? `: ${state.groupName}` : ''}</h1>
        <p className="ra-level"><strong>{levelNote(state.level, rs.length, of, lang)}</strong>{state.year !== null ? ` · ${state.year}` : ''}</p>
        <p className="ra-note" role="note">{t.draft}</p>
        {preview && <p className="ra-pending" role="note">{t.pending}</p>}
        {levelTier && (
          <div className="ra-pending ra-tier-b" role="note">
            <p><strong>{levelTierMark(cat, state.level, lang)}.</strong> {levelTier.note[lang]}</p>
            {members !== null && <p className="ra-small">{t.outside(members)}</p>}
            {boundaryNotes(level, lang).map((x) => <p key={x} className="ra-small">{x}</p>)}
          </div>
        )}
      </header>
      <main id="ra-main">
        <section aria-labelledby="ra-choose-h" className="ra-choose">
          <h2 id="ra-choose-h">{t.choose}</h2>
          <fieldset className="ra-field">
            <legend>{t.level}</legend>
            <div className="ra-row">
              {levelsFor(PROFILE).map((lv) => {
                const mark = levelTierMark(cat, lv, lang);
                return <label key={lv} className="ra-radio"><input type="radio" name="ra-level" value={lv} checked={state.level === lv} onChange={() => { setPage(0); set({ level: lv, units: [], filter: null }); }} /> {LEVEL_TEXT[lv].one[lang]}{mark && <span className="ra-small ra-tier-b"> ({mark})</span>}</label>;
              })}
            </div>
          </fieldset>
          <div className="ra-field">
            <label htmlFor="ra-year">{t.year}</label>{' '}
            <select id="ra-year" value={state.year ?? ''} onChange={(e) => set({ year: Number(e.target.value) })}>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <fieldset className="ra-field">
            <legend>{t.indicators(MAX_INDICATORS)}</legend>
            <ul className="ra-inds">
              {cat.indicators.filter((i) => i.levels.includes(state.level)).map((i) => {
                const ok = usable(i, state.level, state.pending) && fitsYear(i, state.year);
                const on = state.ind.includes(i.id);
                const full = !on && state.ind.length >= MAX_INDICATORS;
                const why = !usable(i, state.level, state.pending) ? t.unusable : !fitsYear(i, state.year) ? t.otherYear : '';
                return (
                  <li key={i.id}>
                    <label className={ok ? '' : 'ra-off'}>
                      <input type="checkbox" checked={on} disabled={!ok || full} onChange={() => set({ ind: on ? state.ind.filter((x) => x !== i.id) : [...state.ind, i.id] })} />{' '}
                      {i.label[lang]} <span className="ra-small">({yearOf(i, lang)}{i.definitions_differ ? `, ${t.diff}` : ''}{!i.compare && ok ? `, ${t.pendingTag}` : ''}{why ? `, ${why}` : ''})</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </fieldset>
          {state.level === 'uat' && units && (
            <div className="ra-field">
              <label htmlFor="ra-filter">{t.filter}</label>{' '}
              <select id="ra-filter" value={state.filter ? `${state.filter.key}:${state.filter.value}` : ''} onChange={(e) => { setPage(0); const [k, ...v] = e.target.value.split(':'); set({ filter: k ? { key: k as 'type', value: v.join(':') } : null }); }}>
                <option value="">{t.none}</option>
                <optgroup label={t.type}>{TYPES.map((x) => <option key={x} value={`type:${x}`}>{x}</option>)}</optgroup>
                <optgroup label={t.size}>{Object.keys(SIZE_TEXT).map((x) => <option key={x} value={`size:${x}`}>{SIZE_TEXT[x][lang]}</option>)}</optgroup>
                <optgroup label={t.deg}>{Object.keys(CLASS_TEXT).map((x) => <option key={x} value={`deg:${x}`}>{CLASS_TEXT[x][lang]}</option>)}</optgroup>
                <optgroup label={t.county}>{Object.entries(units.names).filter(([k]) => k.length === 5).sort((a, b) => a[1].localeCompare(b[1], 'ro')).map(([k, v]) => <option key={k} value={`county:${k}`}>{v}</option>)}</optgroup>
              </select>
            </div>
          )}
          <fieldset className="ra-field">
            <legend>{t.units}</legend>
            <UnitCombobox options={comboOptions} exclude={state.units} onPick={(code) => { setPage(0); set({ units: [...state.units, code] }); }} lang={lang} />
            {state.units.length > 0 ? (
              <ul className="ra-picked">
                {state.units.map((c) => <li key={c}><button type="button" className="chip" onClick={() => set({ units: state.units.filter((x) => x !== c) })}>{t.remove}: {level.units.find((u) => u.code === c)?.name ?? c}</button></li>)}
                <li><button type="button" className="chip" onClick={() => set({ units: [], groupName: null })}>{t.clear}</button></li>
              </ul>
            ) : <p className="ra-small">{t.all}</p>}
          </fieldset>
        </section>

        {!inds.length ? <p role="status">{t.noInd}</p> : (
          <section aria-labelledby="ra-result-h">
            {sentences.length > 0 && (
              <section aria-labelledby="ra-sum-h" className="ra-summary">
                <h2 id="ra-sum-h">{t.sum}</h2>
                <p>{sentences.map((x) => x.text).join(' ')}</p>
              </section>
            )}
            <h2 id="ra-result-h" className="ra-sr">{t.tabs}</h2>
            <div role="tablist" aria-label={t.tabs} className="ra-tabs" onKeyDown={onTabKey}>
              {TABS.map((k, n) => (
                <button key={k} ref={(el) => { tabRefs.current[n] = el; }} type="button" role="tab" id={`ra-tab-${k}`} aria-controls={`ra-panel-${k}`} aria-selected={state.tab === k} tabIndex={state.tab === k ? 0 : -1} className="chip" onClick={() => set({ tab: k })}>{t.tabNames[k]}</button>
              ))}
            </div>
            {state.tab === 'table' ? (
              <div role="tabpanel" id="ra-panel-table" aria-labelledby="ra-tab-table">
                <div className="ra-tools"><button type="button" className="chip" onClick={download}>{t.csv}</button> <button type="button" className="chip" onClick={downloadAll}>{t.csvAll}</button></div>
                <div id="ra-table" className="ra-scroll" tabIndex={0} role="region" aria-label={`${t.table}: ${levelNote(state.level, rs.length, of, lang)}`}>
                  <table>
                    <caption className="ra-sr">{levelNote(state.level, rs.length, of, lang)}{state.year !== null ? `, ${state.year}` : ''}</caption>
                    <thead>
                      <tr>
                        <th scope="col" aria-sort={sort?.key === 'name' ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
                          <button type="button" className="ra-sort" onClick={() => setSort((s) => (s?.key === 'name' ? { key: 'name', dir: s.dir === 1 ? -1 : 1 } : { key: 'name', dir: 1 }))}>{LEVEL_TEXT[state.level].one[lang]}<span className="ra-sr">, {t.sort}</span></button>
                        </th>
                        {state.level === 'uat' && <th scope="col">{t.inCounty}</th>}
                        {inds.map((i) => (
                          <th key={i.id} scope="col" aria-sort={sort?.key === i.id ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
                            <button type="button" className="ra-sort" onClick={() => setSort((s) => (s?.key === i.id ? { key: i.id, dir: s.dir === 1 ? -1 : 1 } : { key: i.id, dir: -1 }))}>
                              {i.label[lang]}<span className="ra-small"> ({unitOf(i, lang) ? `${unitOf(i, lang)}, ` : ''}{yearOf(i, lang)})</span><span className="ra-sr">, {t.sort}</span>
                            </button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {shown.map((r) => (
                        <tr key={r.code}>
                          {rowName(r)}
                          {state.level === 'uat' && <td>{r.parent ?? ''}</td>}
                          {inds.map((i) => <ValueCell key={i.id} i={i} c={r.cells[i.id]} lang={lang} />)}
                        </tr>
                      ))}
                    </tbody>
                    {total && (
                      <tfoot>
                        <tr>
                          <th scope="row">{t.total}<span className="ra-small"> ({t.totalNote})</span></th>
                          {state.level === 'uat' && <td />}
                          {inds.map((i) => <ValueCell key={i.id} i={i} c={{ value: total[i.id].value, reason: total[i.id].reason, coverage: null }} lang={lang} />)}
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
                {pages > 1 && (
                  <div className="ra-pager">
                    <span>{page * PAGE + 1}-{Math.min(sorted.length, (page + 1) * PAGE)} / {sorted.length} {t.rows}</span>{' '}
                    <button type="button" className="chip" disabled={page === 0} onClick={() => setPage(page - 1)}>{t.prev}</button>{' '}
                    <button type="button" className="chip" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>{t.next}</button>
                  </div>
                )}
              </div>
            ) : (
              <div role="tabpanel" id={`ra-panel-${state.tab}`} aria-labelledby={`ra-tab-${state.tab}`}>
                {state.tab === 'map' && first && (shapes ? <RegionalMap shapes={shapes} i={first} rs={rs} level={state.level} lang={lang} /> : <p role="status">{t.loadingMap}</p>)}
                {state.tab === 'strip' && first && <StripChart i={first} rs={rs} pop={pop} focus={state.focus} onFocus={(c) => set({ focus: c })} caption={cite} lang={lang} sources={chartSources(cat, [first], state.level)} />}
                {state.tab === 'multiples' && (shapes ? <SmallMultiples inds={inds} rs={rs} shapes={shapes} level={state.level} lang={lang} /> : <p role="status">{t.loadingMap}</p>)}
                {state.tab === 'scatter' && <ScatterChart a={inds[0]} b={inds[1]} rs={rs} caption={cite} lang={lang} sources={chartSources(cat, [inds[0], inds[1]], state.level)} />}
                {state.tab === 'change' && <ChangeTable from={changeOk ? by[pair.from] : undefined} to={changeOk ? by[pair.to] : undefined} differ={pair.differ} rs={changeRows} lang={lang} />}
                {state.tab === 'report' && (
                  <article className="ra-report" aria-labelledby="ra-rep-h">
                    <h2 id="ra-rep-h">{t.reportOf}: {inds.map((i) => i.label[lang]).join(', ')}</h2>
                    <p><strong>{levelNote(state.level, rs.length, of, lang)}</strong>{state.year !== null ? ` · ${state.year}` : ''}</p>
                    <p className="ra-tools"><button type="button" className="chip" onClick={() => window.print()}>{t.print}</button></p>
                    {sentences.length > 0 && <p>{sentences.map((x) => x.text).join(' ')}</p>}
                    {first && shapes && first.map && <RegionalMap shapes={shapes} i={first} rs={rs} level={state.level} lang={lang} />}
                    <table>
                      <caption>{levelNote(state.level, rs.length, of, lang)}</caption>
                      <thead><tr><th scope="col">{LEVEL_TEXT[state.level].one[lang]}</th>{inds.map((i) => <th key={i.id} scope="col">{i.label[lang]} ({yearOf(i, lang)})</th>)}</tr></thead>
                      <tbody>{sorted.map((r) => <tr key={r.code}><th scope="row">{r.name}</th>{inds.map((i) => <ValueCell key={i.id} i={i} c={r.cells[i.id]} lang={lang} />)}</tr>)}</tbody>
                    </table>
                  </article>
                )}
              </div>
            )}
            <p className="ra-cite ra-small"><strong>{t.cite}:</strong> {cite}</p>
            <p className="ra-maup ra-small" role="note">{MAUP_NOTE[lang]}</p>
            <section aria-labelledby="ra-notes-h" className="ra-notes">
              <h2 id="ra-notes-h">{t.notes}</h2>
              <dl>
                {inds.map((i) => (
                  <div key={i.id}>
                    <dt>{i.label[lang]}{i.definitions_differ ? ` (${t.diff})` : ''}</dt>
                    <dd>{i.note[lang]} {i.source_name}; {t.tier} {i.tier_note ? 'A? (B)' : i.tier}. <span className="ra-small">{i.definition_id}</span></dd>
                  </div>
                ))}
              </dl>
              <h3>{t.provisional}</h3>
              <ul className="ra-small">{t.prov.map((x) => <li key={x}>{x}</li>)}</ul>
            </section>
          </section>
        )}
      </main>
    </div>
  );
}

const getJson = async <X,>(path: string): Promise<X> => {
  const r = await fetch(dataUrl(path));
  if (!r.ok) throw new Error(`${r.status}`);
  return r.json() as Promise<X>;
};
export const regionalPath = (name: string) => `data/ro/regional/${name}.json`;

/** The page: reads the catalog and the chosen level; the UAT level and the units table only when needed (the UAT
 *  level, a filter, or a pick whose total is computed); the outlines only when the map tab is open. */
export function RegionalAnalysis({ search }: { search: string }) {
  const [state, setState] = useState<RegionalState | null>(null);
  const [cat, setCat] = useState<RegionalCatalog | null>(null);
  const [levels, setLevels] = useState<Partial<Record<Level, LevelFile>>>({});
  const [units, setUnits] = useState<UnitsFile | null>(null);
  const [shapes, setShapes] = useState<Partial<Record<Level, Shapes>>>({});
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    getJson<RegionalCatalog>(regionalPath('catalog')).then((c) => {
      if (!live) return;
      setCat(c);
      import('../core/regional/route').then((m) => { if (live) setState(m.settle(m.readRegional(search), c)); });
    }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [search]);
  const need: Level[] = state ? [...new Set<Level>([state.level, ...(state.units.length ? ['uat' as Level] : [])])] : [];
  const needUnits = !!state && (state.level === 'uat' || state.units.length > 0);
  useEffect(() => {
    for (const lv of need) if (!levels[lv]) getJson<LevelFile>(regionalPath(lv)).then((f) => setLevels((x) => ({ ...x, [lv]: f }))).catch(() => setFailed(true));
    if (needUnits && !units) getJson<UnitsFile>(regionalPath('units')).then(setUnits).catch(() => setFailed(true));
    if (state && ['map', 'multiples', 'report'].includes(state.tab) && !shapes[state.level]) getJson<Shapes>(regionalPath(`shapes-${state.level}`)).then((s) => setShapes((x) => ({ ...x, [state.level]: s }))).catch(() => setFailed(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.level, state?.tab, state?.units.length, needUnits]);
  useEffect(() => { if (state) { document.title = T[state.lang].title; history.replaceState(null, '', writeRegional(state)); } }, [state]);
  const lang: L = state?.lang ?? (new URLSearchParams(search).get('l') === 'en' ? 'en' : 'ro');
  if (failed) return <main className="regional" lang={lang}><p role="alert">{T[lang].failed}</p></main>;
  const level = state ? levels[state.level] : undefined;
  if (!cat || !state || !level || (needUnits && !units)) return <main className="regional" lang={lang}><p role="status">{T[lang].loading}</p></main>;
  return <RegionalAnalysisView cat={cat} level={level} units={units} uat={levels.uat ?? null} shapes={shapes[state.level] ?? null} state={state} onChange={setState} />;
}
