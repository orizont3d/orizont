// The city profile page: one city, chapter by chapter, every figure with its year, source, tier and certainty, the
// gaps said by name, and how many of the 41 cities have the same figure. A list first (tables, one per chapter): the
// page is complete without a map. No new map: "See on the map" opens the existing module in the app. Its own route,
// `?f=profil&profil=<place>` (core/city-profile.ts profileRoute); off without the flag. PROVISIONAL: no ranking, no
// composite index, no polarity; the comparison strip (M5) is not drawn yet, only "n of 41 cities, median".
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import './CityProfile.styles.css';
import { dataUrl } from '@orizont3d/data/data';
import {
  chapters, formatValue, gaps, NULL_REASON_TEXT, printSources, strip, summary,
  type Catalog, type Certainty, type CityProfile as Profile, type IndicatorMeta, type ProfileEntry, type ProfilesIndex,
} from '../core/city-profile';
import type { Lang } from '../core/types';
import { catalogPath, chapterModules, DECISIONS, indexPath, linkHere, profilePath } from '../core/city-profile-decisions';
import { StripCompare } from './StripCompare';
import { regionalHref } from '../core/regional/route';
import { REGIONAL_ON } from '../core/regional-flag';
import { PROFILE } from '../core/profile';
import { licenceOutputsOn } from '../core/licence/outputs-flag';
import { WithheldNote } from './WithheldNote';
import { licenseGate, outputProfileOf } from '@orizont3d/core/licence/output-gate';

const T = {
  ro: {
    pageName: DECISIONS.name.ro, regional: 'În analizele regionale', amongCounty: (c: string) => `${c} printre UAT-urile județului`, countyAmong: 'Județul printre județe',
    skip: 'Sari la conținut', toc: 'Cuprins', table: 'tabel', sum: 'Pe scurt', viewAs: 'Arată stratul ca', mapMode: 'Hartă', listMode: 'Listă', close: 'Închide', openApp: 'Deschide în aplicație', compare: 'Compară', hideCompare: 'Ascunde comparația', layer: 'Strat', draft: 'Schiță: lista de indicatori și regulile de comparație așteaptă deciziile ei (provizoriu).',
    print: 'Tipărește / PDF', loading: 'Se încarcă profilul…', failed: 'Profilul acestui oraș nu s-a putut citi.',
    indicator: 'Indicator', value: 'Valoare', year: 'An', source: 'Sursă', others: 'Celelalte orașe', map: 'Vezi pe hartă',
    unknown: 'Nu știm', read: 'citit în', marked: 'valoare marcată în TEMPO', tier: 'nivel', onlyHere: 'doar aici', chapterMaps: 'Pe hartă, în acest capitol',
    of: (n: number, of: number) => `${n} din ${of} orașe au date`, median: 'mediana', noCompare: 'nu se compară',
    gaps: 'Ce nu știm', gapsQ: 'Toate golurile profilului, cu motivul.', why: 'De ce lipsește', note: 'Notă',
    counts: (v: number, g: number) => `${v} cifre, ${g} goluri`, county: 'județul', siruta: 'SIRUTA', generated: 'Generat',
    certainty: { near: '', likely: 'estimat (model)', foreseeable: 'estimare pe ipoteze', hypothetical: 'ilustrativ' } as Record<Certainty, string>,
  },
  en: {
    pageName: DECISIONS.name.en, regional: 'In the regional analysis', amongCounty: (c: string) => `${c} among the units of its county`, countyAmong: 'Its county among the counties',
    skip: 'Skip to content', toc: 'Contents', table: 'table', sum: 'In short', viewAs: 'Show the layer as', mapMode: 'Map', listMode: 'List', close: 'Close', openApp: 'Open in the app', compare: 'Compare', hideCompare: 'Hide the comparison', layer: 'Layer', draft: 'Draft: the indicator list and the comparison rules wait for decisions still open (provisional).',
    print: 'Print / PDF', loading: 'Loading the profile…', failed: "This city's profile could not be read.",
    indicator: 'Indicator', value: 'Value', year: 'Year', source: 'Source', others: 'Other cities', map: 'See on the map',
    unknown: "We don't know", read: 'read in', marked: 'value marked in TEMPO', tier: 'tier', onlyHere: 'only here', chapterMaps: 'On the map, in this chapter',
    of: (n: number, of: number) => `${n} of ${of} cities have data`, median: 'median', noCompare: 'not compared',
    gaps: "What we don't know", gapsQ: 'Every gap of the profile, with its reason.', why: 'Why it is missing', note: 'Note',
    counts: (v: number, g: number) => `${v} figures, ${g} gaps`, county: 'county', siruta: 'SIRUTA', generated: 'Generated',
    certainty: { near: '', likely: 'estimated (model)', foreseeable: 'estimate on assumptions', hypothetical: 'illustration' } as Record<Certainty, string>,
  },
};

const UNIT: Record<string, { ro: string; en: string }> = {
  persons: { ro: 'persoane', en: 'people' }, count: { ro: '', en: '' }, class: { ro: '', en: '' }, places: { ro: 'locuri', en: 'places' },
  nights: { ro: 'nopți', en: 'nights' }, 'persons/km2': { ro: 'loc. / km²', en: 'people / km²' }, km2: { ro: 'km²', en: 'km²' },
  m2: { ro: 'm²', en: 'm²' }, 'm2/person': { ro: 'm² / locuitor', en: 'm² / person' }, 'm3/person': { ro: 'm³ / locuitor', en: 'm³ / person' },
  'thousand m3': { ro: 'mii m³', en: 'thousand m³' }, 'per 1,000': { ro: 'la 1.000 de locuitori', en: 'per 1,000 people' },
  degC: { ro: '°C', en: '°C' }, 'lei/person': { ro: 'lei / locuitor', en: 'lei / person' }, 'GWh/year': { ro: 'GWh / an', en: 'GWh / year' },
};
const unitText = (u: string, lang: Lang) => (UNIT[u] ? UNIT[u][lang] : u);
const anchor = (d: string) => `cp-${d.toLowerCase()}`;

function ValueCell({ meta, entry, lang }: { meta: IndicatorMeta; entry: ProfileEntry; lang: Lang }) {
  const t = T[lang];
  if (entry.value === null) {
    const reason = entry.null_reason ? NULL_REASON_TEXT[entry.null_reason][lang] : '';
    return <td className="cp-gap"><strong>{t.unknown}</strong>{reason ? `: ${reason}` : ''}</td>;
  }
  const u = meta.value_type === 'number' ? unitText(meta.unit, lang) : '';
  const est = t.certainty[meta.certainty];
  return (
    <td className="cp-value">
      <span className="cp-num">{formatValue(entry.value, lang)}</span>{u ? ` ${u}` : ''}
      {est && <span className="cp-est"> · {est}</span>}
      {entry.marked && DECISIONS.tempo_mark === 'page' && <span className="cp-small"> · {t.marked}</span>}
      {meta.value_note && <span className="cp-est"> · {meta.value_note[lang]}</span>}
    </td>
  );
}

function OthersCell({ meta, index, unitId, lang, open, onToggle }: { meta: IndicatorMeta; index: ProfilesIndex | null; unitId: string; lang: Lang; open: boolean; onToggle: () => void }) {
  const t = T[lang];
  if (!meta.compare || !index) return <td className="cp-small">{t.noCompare}</td>;
  const s = strip(index, meta.id, unitId);
  if (!s) return <td className="cp-small">{t.noCompare}</td>;
  return (
    <td className="cp-small">
      {t.of(s.n, s.of)}
      {s.median !== null && s.n > 1 && <>; {t.median} {formatValue(s.median, lang)}</>}
      {s.n > 0 && <> <button type="button" className="cp-link" aria-expanded={open} aria-controls={`cp-cmp-${meta.id.replace(/\W/g, '-')}`} onClick={onToggle}>{open ? t.hideCompare : t.compare}<span className="cp-sr">: {meta.label[lang]}</span></button></>}
    </td>
  );
}

export function CityProfileView({ cat, profile, index, lang, act: actProp }: { cat: Catalog; profile: Profile; index: ProfilesIndex | null; lang: Lang; /** Act on the license gate's answer (default: ?f=licente-iesiri). */ act?: boolean }) {
  const t = T[lang];
  // C10b: the one license gate over what the print carries (path `print`). A public path: it acts on the answer only
  // with ?f=licente-iesiri (core/licence/outputs-flag.ts); without the flag the print button works as before.
  const [act] = useState(() => actProp ?? licenceOutputsOn());
  const printGate = licenseGate(printSources(cat, profile), outputProfileOf(PROFILE), 'print');
  const printHeld = act && !printGate.ok;
  const cs = chapters(cat, profile);
  const missing = gaps(cat, profile);
  const modules = new Set(profile.modules ?? []);
  const name = profile.unit.name;
  const appHref = (m: string, mode?: 'map' | 'list') => `?place=${encodeURIComponent(profile.place ?? '')}&m=${encodeURIComponent(m)}${mode === 'map' ? '&only=map' : mode === 'list' ? '&view=list' : ''}&l=${lang}`;
  const sentences = summary(profile, lang);
  // the links to the regional analysis page, from the unit's own codes; none without a SIRUTA, none in a build where
  // the page does not mount
  const unitCodes = { siruta: profile.siruta ?? '', nuts3: profile.unit.codes?.nuts ?? null };
  const toUats = REGIONAL_ON && profile.siruta ? regionalHref(unitCodes, 'county-uats', lang) : null;
  const toCounties = REGIONAL_ON && profile.siruta ? regionalHref(unitCodes, 'counties', lang) : null;
  // One layer panel at a time, opened only by the reader ("See on the map"), never by scrolling; Escape closes it and
  // gives the focus back to the button that opened it. The panel is the existing app in a frame: no new map here.
  const [panel, setPanel] = useState<{ domain: string; module: string; label: string } | null>(null);
  const [mode, setMode] = useState<'map' | 'list'>('map');
  const [cmp, setCmp] = useState<string | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const closePanel = () => { setPanel(null); opener.current?.focus(); };
  const onPanelKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); closePanel(); } };
  return (
    <div className="city-profile" lang={lang}>
      <a className="cp-skip" href="#cp-main">{t.skip}</a>
      <header className="cp-head">
        <p className="cp-kicker">{t.pageName}</p>
        <h1>{name}</h1>
        <p className="cp-sub">{t.siruta} {profile.siruta}{profile.unit.codes?.county_code ? ` · ${t.county} ${profile.unit.codes.county_code}` : ''} · {t.generated} {profile.generated.slice(0, 10)}</p>
        {profile.provisional && <p className="cp-draft" role="note">{t.draft}</p>}
        <div className="cp-tools">
          <button type="button" className="chip cp-print" disabled={printHeld} aria-describedby={printHeld ? 'cp-withheld' : undefined} onClick={() => { if (!printHeld) window.print(); }}>{t.print}</button>
          <div role="group" aria-label={t.viewAs} className="cp-mode">
            <button type="button" className="chip" aria-pressed={mode === 'map'} onClick={() => setMode('map')}>{t.mapMode}</button>
            <button type="button" className="chip" aria-pressed={mode === 'list'} onClick={() => setMode('list')}>{t.listMode}</button>
          </div>
        </div>
        {act && <WithheldNote id="cp-withheld" lang={lang} result={printGate} />}
      </header>
      {(toUats || toCounties) && (
        <nav className="cp-regional" aria-label={t.regional}>
          <h2 className="cp-regional-title">{t.regional}</h2>
          <ul>
            {toUats && <li><a href={toUats}>{t.amongCounty(name)}</a></li>}
            {toCounties && <li><a href={toCounties}>{t.countyAmong}</a></li>}
          </ul>
        </nav>
      )}
      <nav className="cp-toc" aria-label={t.toc}>
        <h2 className="cp-toc-title">{t.toc}</h2>
        <ol>
          {cs.map((c) => {
            const g = c.rows.filter((r) => r.entry.value === null).length;
            return <li key={c.domain}><a href={`#${anchor(c.domain)}`}>{c.label[lang]}</a> <span className="cp-small">({t.counts(c.rows.length - g, g)})</span></li>;
          })}
          <li><a href="#cp-gaps">{t.gaps}</a> <span className="cp-small">({missing.length})</span></li>
        </ol>
      </nav>
      <main id="cp-main" tabIndex={-1}>
        {sentences.length > 0 && (
          <section aria-labelledby="cp-sum-h" className="cp-summary">
            <h2 id="cp-sum-h">{t.sum}</h2>
            <p>{sentences.map((x) => x.text).join(' ')}</p>
          </section>
        )}
        {cs.map((c) => (
          <section key={c.domain} id={anchor(c.domain)} aria-labelledby={`${anchor(c.domain)}-h`} className="cp-chapter">
            <h2 id={`${anchor(c.domain)}-h`}>{c.label[lang]}</h2>
            <p className="cp-q">{c.question[lang]}</p>
            <div className="cp-scroll" tabIndex={0} role="group" aria-label={`${c.label[lang]}, ${t.table}`}>
              <table>
                <caption className="cp-sr">{c.label[lang]}: {t.counts(c.rows.filter((r) => r.entry.value !== null).length, c.rows.filter((r) => r.entry.value === null).length)}</caption>
                <thead><tr><th scope="col">{t.indicator}</th><th scope="col">{t.value}</th><th scope="col">{t.year}</th><th scope="col">{t.source}</th><th scope="col">{t.others}</th></tr></thead>
                <tbody>
                  {c.rows.map(({ meta, entry }) => {
                    const src = cat.sources[meta.source];
                    return (
                      <tr key={meta.id}>
                        <th scope="row">
                          {meta.label[lang]}
                          {meta.scope === 'C' && <span className="cp-only"> · {t.onlyHere}</span>}
                          {meta.definition_note && <span className="cp-note">{meta.definition_note[lang]}</span>}
                          {meta.module && modules.has(meta.module) && linkHere(profile.place, meta.module, c.domain) && (
                            <button type="button" className="cp-map cp-link" aria-expanded={panel?.domain === c.domain && panel.module === meta.module}
                              onClick={(e) => { opener.current = e.currentTarget; setPanel({ domain: c.domain, module: meta.module!, label: meta.label[lang] }); }}>
                              {t.map}<span className="cp-sr">: {meta.label[lang]}</span>
                            </button>
                          )}
                        </th>
                        <ValueCell meta={meta} entry={entry} lang={lang} />
                        <td>{entry.year === null ? '' : entry.year_basis === 'read' ? `${t.read} ${entry.year}` : entry.year}</td>
                        <td className="cp-small">{src ? src.name : meta.source} ({t.tier} {meta.tier})</td>
                        <OthersCell meta={meta} index={index} unitId={profile.unit.id} lang={lang} open={cmp === meta.id} onToggle={() => setCmp(cmp === meta.id ? null : meta.id)} />
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {(() => {
              // M6: the chapter's other bound modules (module-chapters.json), those no row of the table links already
              const linked = new Set(c.rows.map((r) => r.meta.module).filter((m): m is string => Boolean(m)));
              const more = chapterModules(profile.place, c.domain).filter((m) => modules.has(m) && !linked.has(m));
              return more.length > 0 && (
                <div className="cp-mods">
                  <h3 id={`${anchor(c.domain)}-mods`} className="cp-small">{t.chapterMaps}</h3>
                  <ul aria-labelledby={`${anchor(c.domain)}-mods`}>
                    {more.map((m) => (
                      <li key={m}>
                        <button type="button" className="cp-link" aria-expanded={panel?.domain === c.domain && panel.module === m}
                          onClick={(e) => { opener.current = e.currentTarget; setPanel({ domain: c.domain, module: m, label: m }); }}>
                          {t.map}<span className="cp-sr">:</span> <code>{m}</code>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })()}
            {index && c.rows.filter(({ meta }) => meta.id === cmp).map(({ meta }) => (
              <div key={meta.id} id={`cp-cmp-${meta.id.replace(/\W/g, '-')}`} className="cp-cmp">
                <StripCompare meta={meta} index={index} unitId={profile.unit.id} lang={lang} />
              </div>
            ))}
            {panel?.domain === c.domain && (
              <div className="cp-panel" role="region" aria-label={`${t.layer}: ${panel.label}`} onKeyDown={onPanelKey}>
                <iframe title={`${mode === 'map' ? t.mapMode : t.listMode}: ${panel.label}, ${name}`} src={appHref(panel.module, mode)} loading="lazy" className="cp-frame" />
                <p className="cp-panel-tools">
                  <a href={appHref(panel.module)}>{t.openApp}</a>{' '}
                  <button type="button" className="chip" onClick={closePanel}>{t.close}</button>
                </p>
              </div>
            )}
          </section>
        ))}
        <section id="cp-gaps" aria-labelledby="cp-gaps-h" className="cp-chapter">
          <h2 id="cp-gaps-h">{t.gaps}</h2>
          <p className="cp-q">{t.gapsQ}</p>
          <div className="cp-scroll" tabIndex={0} role="group" aria-label={`${t.gaps}, ${t.table}`}>
            <table>
              <caption className="cp-sr">{t.gaps}: {missing.length}</caption>
              <thead><tr><th scope="col">{t.indicator}</th><th scope="col">{t.why}</th><th scope="col">{t.note}</th></tr></thead>
              <tbody>
                {missing.map((g) => (
                  <tr key={g.meta.id}><th scope="row">{g.meta.label[lang]}</th><td>{NULL_REASON_TEXT[g.reason][lang]}</td><td className="cp-small">{g.note ?? ''}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}

const getJson = async <X,>(path: string): Promise<X> => {
  const r = await fetch(dataUrl(path));
  if (!r.ok) throw new Error(`${r.status}`);
  return r.json() as Promise<X>;
};

/** The page: reads the catalog, the city's profile and the national index (the index is optional: without it the
 *  comparison column says "not compared"). */
export function CityProfile({ place, lang }: { place: string; lang: Lang }) {
  const t = T[lang];
  const [data, setData] = useState<{ cat: Catalog; profile: Profile; index: ProfilesIndex | null } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    Promise.all([getJson<Catalog>(catalogPath()), getJson<Profile>(profilePath(place)), getJson<ProfilesIndex>(indexPath()).catch(() => null)])
      .then(([cat, profile, index]) => { if (live) setData({ cat, profile, index }); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [place]);
  useEffect(() => { if (data) document.title = `${T[lang].pageName}: ${data.profile.unit.name}`; }, [data, lang]);
  if (failed) return <main className="city-profile" lang={lang}><p role="alert">{t.failed}</p></main>;
  if (!data) return <main className="city-profile" lang={lang}><p role="status">{t.loading}</p></main>;
  return <CityProfileView cat={data.cat} profile={data.profile} index={data.index} lang={lang} />;
}
