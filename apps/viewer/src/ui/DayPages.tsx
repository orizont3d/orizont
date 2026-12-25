// The catalogue of the 30 days:?zi=all is the index (a card per day: date, challenge, place, the source in one
// line),?zi=<story id> one day's page. A plain document (headings, lists, links), readable without the map; loaded
// only on these addresses. The index filters by place and by a word (the challenge, the title, the source), the
// count said for screen readers.
import { storiesListLink } from '../core/from-story';
import { useEffect, useState } from 'react';
import { dataUrl } from '@orizont3d/data/data';
import type { Manifest } from '@orizont3d/data/manifest';
import { cardsFor } from '../core/series-cards-build';
import { places } from '../core/config';
import { authorsLine, catalogueStories, dayDate, dayHeading, filterDays, neighbours, type Where } from '../core/day-pages';
import { modules } from '../core/modules';
import { stories } from '../core/stories';
import type { Lang } from '../core/types';
import { thumbs } from './story-thumbs';
import { PUBLIC } from '../core/public-build';

const T = {
  ro: { play: 'Pornește povestea', more: (p: string) => `Mai multe povești pe hartă: ${p}`, sources: 'Sursele datelor', index: 'Cele 30 de zile', data: 'Date', open: 'Deschide harta zilei', present: 'Prezintă ca slide-uri', all: 'Toate zilele', prev: 'Ziua anterioară', next: 'Ziua următoare', how: 'Cum se citește', none: 'Nu există o zi cu acest nume.', note: 'Catalog local, până la lansare.', filter: 'Filtrează zilele', recap: 'Recapitularea: o cifră pe zi', recapNote: 'Cifra fiecărei zile, citită din datele ei (manifestul locului); o zi fără cifră citibilă rămâne fără.', every: 'Toate locurile', others: 'Alte locuri', word: 'Caută (temă, titlu, sursă)', shown: (n: number, of: number) => `${n} din ${of} zile` },
  en: { play: 'Play the story', more: (p: string) => `More map stories in ${p}`, sources: 'The data sources', index: 'The 30 days', data: 'The data', open: 'Open the day\'s map', present: 'Present as slides', all: 'All days', prev: 'Previous day', next: 'Next day', how: 'How to read it', none: 'There is no day with this name.', note: 'Local catalog, until the launch.', filter: 'Filter the days', recap: 'The recap: one figure a day', recapNote: 'Each day\'s figure, read from its data (the place\'s manifest); a day without a readable figure stays without.', every: 'All places', others: 'Other places', word: 'Search (theme, title, source)', shown: (n: number, of: number) => `${n} of ${of} days` },
};

export function DayPages({ id, lang }: { id: string; lang: Lang }) {
  const t = T[lang];
  const list = catalogueStories(stories);
  const link = (q: string) => `?${q}${lang === 'en' ? '&l=en' : ''}`;
  const style = { maxWidth: 820, margin: '0 auto', padding: '24px 16px', overflow: 'auto', height: '100vh' } as const;
  if (id === 'all' || !id) return <DayIndex list={list} lang={lang} link={link} style={style} />;
  if (id === 'recap') return <Recap list={list} lang={lang} link={link} style={style} />;

  const s = list.find((x) => x.id === id);
  if (!s) return <main style={style}><p>{t.none}</p><p><a href={link('zi=all')}>{t.all}</a></p></main>;
  const { prev, next } = neighbours(list, s.id);
  const authors = authorsLine(s, modules, places);
  // The public page is the story's own, its title as the heading, one button into the story (Story, step 1), the
  // sources after it; no "Day NN/30", no walk through days.
  if (PUBLIC) {
    const placeName = places[s.place]?.name[lang] ?? s.place;
    return (
      <main style={style} className="day-pages">
        <h1>{s.title[lang]}</h1>
        <p className="small mono">{placeName}</p>
        <p>{s.objective[lang]}</p>
        {thumbs[s.id] && <img src={thumbs[s.id]} alt="" style={{ width: '100%', borderRadius: 6 }} />}
        <p><a className="primary-action" href={link(`story=${s.id}&s=1`)}>{t.play}</a></p>
        {s.howToRead?.length ? <><h2 style={{ fontSize: 18 }}>{t.how}</h2><ul>{s.howToRead.map((h) => <li key={h.en}>{h[lang]}</li>)}</ul></> : null}
        <h2 style={{ fontSize: 18 }}>{t.sources}</h2>
        <p className="small">{authors.join('; ') || '-'}</p>
        {/* the place's Stories list open, this story focused in it (core/from-story.ts, the one way back to the stories) */}
        <p><a href={storiesListLink(lang === 'en' ? '?l=en' : '', s.place, s.id)}>{t.more(placeName)}</a></p>
      </main>
    );
  }
  return (
    <main style={style} className="day-pages">
      <p className="small"><strong>{t.data}:</strong> {authors.join('; ') || '-'}</p>
      <p className="small mono">{dayDate(s.day)} · {places[s.place]?.name[lang] ?? s.place}</p>
      <h1>{dayHeading(s, lang)}</h1>
      <h2 style={{ fontSize: 20 }}>{s.title[lang]}</h2>
      <p>{s.objective[lang]}</p>
      {thumbs[s.id] && <img src={thumbs[s.id]} alt={s.title[lang]} style={{ width: '100%', borderRadius: 6 }} />}
      {s.howToRead?.length ? <><h3>{t.how}</h3><ul>{s.howToRead.map((h) => <li key={h.en}>{h[lang]}</li>)}</ul></> : null}
      <p><a className="primary-action" href={link(`story=${s.id}`)}>{t.open}</a> <a href={link(`story=${s.id}&mode=slides&s=1`)}>{t.present}</a></p>
      <nav aria-label={t.all} style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        {prev && <a href={link(`zi=${prev.id}`)}>{t.prev}: {dayHeading(prev, lang)}</a>}
        <a href={link('zi=all')}>{t.all}</a>
        {next && <a href={link(`zi=${next.id}`)}>{t.next}: {dayHeading(next, lang)}</a>}
      </nav>
    </main>
  );
}

/** The index of the days, filtered by place (Cluj, Manhattan or the others) and by a word. */
function DayIndex({ list, lang, link, style }: { list: ReturnType<typeof catalogueStories>; lang: Lang; link: (q: string) => string; style: object }) {
  const t = T[lang];
  const [where, setWhere] = useState<Where>('');
  const [word, setWord] = useState('');
  const shown = filterDays(list, where, word, lang, modules, places);
  return (
    <main style={style} className="day-pages">
      <h1>{t.index}</h1>
      <p className="small muted">{t.note} <a href={link('zi=recap')}>{t.recap}</a></p>
      <fieldset style={{ border: 0, padding: 0, margin: '12px 0', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <legend className="visually-hidden">{t.filter}</legend>
        {(['', 'cluj-napoca', 'manhattan', 'other'] as const).map((p) => (
          <button key={p || 'all'} type="button" className="chip" aria-pressed={where === p} onClick={() => setWhere(p)}>{p === '' ? t.every : p === 'other' ? t.others : places[p]?.name[lang] ?? p}</button>
        ))}
        <input type="search" value={word} onChange={(e) => setWord(e.target.value)} placeholder={t.word} aria-label={t.word} style={{ flex: '1 1 180px' }} />
      </fieldset>
      <p className="small muted" role="status">{t.shown(shown.length, list.length)}</p>
      <ol style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))' }}>
        {shown.map((s) => (
          <li key={s.id} className="panel" style={{ padding: 12 }}>
            {thumbs[s.id] && <img src={thumbs[s.id]} alt="" style={{ width: '100%', borderRadius: 4 }} />}
            <p className="small mono">{dayDate(s.day)} · {places[s.place]?.name[lang] ?? s.place}</p>
            <h2 style={{ fontSize: 16, margin: '4px 0' }}><a href={link(`zi=${s.id}`)}>{dayHeading(s, lang)}</a></h2>
            <p className="small">{s.title[lang]}</p>
            <p className="small muted">{authorsLine(s, modules, places)[0] ?? '-'}</p>
          </li>
        ))}
      </ol>
    </main>
  );
}

/** The recap of the days: each day's tile with its thumbnail and its one figure, the series cards' number read from
 *  the place's manifest (no figure when none can be read). */
function Recap({ list, lang, link, style }: { list: ReturnType<typeof catalogueStories>; lang: Lang; link: (q: string) => string; style: object }) {
  const t = T[lang];
  const [manifests, setManifests] = useState<Record<string, Manifest | null>>({});
  useEffect(() => {
    let alive = true;
    const ids = [...new Set(list.map((s) => s.place))];
    void Promise.all(ids.map((pid) => fetch(dataUrl(`data/${pid}/manifest.json`)).then((r) => (r.ok ? r.json() : null)).catch(() => null)))
      .then((ms) => { if (alive) setManifests(Object.fromEntries(ids.map((pid, i) => [pid, ms[i]]))); });
    return () => { alive = false; };
  }, [list]);
  const ctx = { lang, layerOf: (m: string) => modules[m]?.requires[0], moduleTitle: (m: string) => modules[m]?.title, placeName: (pid: string) => places[pid]?.name[lang] ?? pid, manifests, stories: list };
  return (
    <main style={style} className="day-pages">
      <h1>{t.recap}</h1>
      <p className="small muted">{t.recapNote} <a href={link('zi=all')}>{t.all}</a></p>
      <ol style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
        {list.map((s) => {
          const n = cardsFor(s, ctx).number;
          return (
            <li key={s.id} className="panel" style={{ padding: 8 }}>
              {thumbs[s.id] && <img src={thumbs[s.id]} alt="" style={{ width: '100%', borderRadius: 4 }} />}
              <p className="small mono" style={{ margin: '4px 0' }}><a href={link(`zi=${s.id}`)}>{dayHeading(s, lang)}</a></p>
              {n ? <p style={{ margin: 0 }}><strong>{n.value}</strong> <span className="small muted">{n.label}</span></p> : <p className="small muted" style={{ margin: 0 }}>-</p>}
            </li>
          );
        })}
      </ol>
    </main>
  );
}

