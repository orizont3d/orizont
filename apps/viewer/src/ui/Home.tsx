// The start screen: the Earth at night with the curated places marked; pick one, or let it tell its 30 days in
// three minutes. Everything here is also a list with buttons, so the globe is never the only way in.
import './first-screen.css';
import { useState } from 'react';
import { productName } from '../core/demo';
import { startCredit } from '../core/start-credit';
import { Play, ChevronRight } from 'lucide-react';
import type { Lang, Place } from '../core/types';
import { MOMENTS, type Quake } from '../core/quakes';
import { skyAt } from '../core/sky-moment';
import { LOOK } from '../three/planets';
import { SiteFooter } from './SiteFooter';
import { HomeStart, type StartProps } from './HomeStart';
import { LiveLayersSwitch, type LiveLayersEntry } from './LiveLayersSwitch';

interface Props {
  lang: Lang;
  places: Place[];
  /** Days with a story, per place. */
  days: Record<string, number>;
  onPick: (id: string) => void;
  onTour: (id: string) => void;
  /** The tour across scales: globe, region, city. */
  onScales?: () => void;
  /** The simple interface's place list (ui/PlaceTree.tsx, country > region > place) in place of the flat one. */
  tree?: (places: Place[]) => React.ReactNode;
  /** The time machine: the moment shown (UTC minute) or undefined for now. */
  when?: string;
  quakes: Quake[];
  onWhen: (when: string | undefined) => void;
  /** Turn the globe so the Sun or the Moon shows beside it. */
  /** The space view of a body; absent = no such buttons (the public build, where the space view is parked). */
  onShow?: (body: 'sun' | 'moon' | 'system') => void;
  /** The public build's start screen: the title, one line, the places, the place card (ui/HomeStart.tsx). */
  start?: StartProps;
  /** The global view's switch ("Live layers") of the private start screen; the public one has it in `start`. */
  live?: LiveLayersEntry;
}

const T = {
  ro: { eyebrow: 'Orașul, din date deschise', title: productName('ro'), lead: 'Orașul, din date deschise, în 3D. Alege un loc de pe glob sau pornește un tur al poveștilor lui.', explore: 'Explorează', entryExplore: 'Explorează un loc', entryStory: 'Urmărește o poveste', scales: 'Clujul pe trei scări: de la Pământ la strada ta', tour: 'Tur: poveștile locului', play: 'Play', days: 'zile', yoursOpen: 'Și orașul tău? Codul e deschis: pagina despre cum e făcut spune ce îi trebuie unui loc.', moment: 'Pământul la un moment', showSun: 'Arată Soarele', showMoon: 'Arată Luna', showSystem: 'Arată sistemul solar', utc: 'Data și ora (UTC)', now: 'Acum', pick: 'Un moment din istorie', choose: 'alege...', moon: 'Luna', lit: 'luminată', up: 'deasupra orizontului', down: 'sub orizont', over: 'Deasupra Clujului', none: 'nicio planetă', sunDown: 'Soarele e sub orizont la Cluj', sunUp: 'Soarele e deasupra orizontului la Cluj', quakesLive: 'Cutremure M2,5+ în ultima zi', quakesPast: 'Cutremure M4,5+ în cele 30 de zile dinainte', strongest: 'cel mai puternic', depth: 'adâncime', list: 'Cele mai puternice', lights: 'Imaginile de zi și de noapte și norii sunt texturi fixe, nu cerul de azi; terminatorul și lumina Lunii pe norii de noapte urmează momentul ales. Cutremurele sunt numărate aici, nu desenate pe glob. Cutremure: USGS.' },
  en: { eyebrow: 'The city, from open data', title: productName('en'), lead: 'The city, from open data, in 3D. Pick a place on the globe, or start a tour of its stories.', explore: 'Explore', entryExplore: 'Explore a place', entryStory: 'Follow a story', scales: 'Cluj in three scales: from the Earth to your street', tour: 'Tour: the place\'s stories', play: 'Play', days: 'days', yoursOpen: 'Your city too? The code is open: the page on how it is made says what a place needs.', moment: 'The Earth at a moment', showSun: 'Show the Sun', showMoon: 'Show the Moon', showSystem: 'Show the solar system', utc: 'Date and time (UTC)', now: 'Now', pick: 'A moment in history', choose: 'choose...', moon: 'Moon', lit: 'lit', up: 'above the horizon', down: 'below the horizon', over: 'Above Cluj', none: 'no planet', sunDown: 'The Sun is below the horizon in Cluj', sunUp: 'The Sun is above the horizon in Cluj', quakesLive: 'Earthquakes M2.5+ in the past day', quakesPast: 'Earthquakes M4.5+ in the 30 days before', strongest: 'the strongest', depth: 'deep', list: 'The strongest', lights: 'The day and night pictures and the clouds are fixed textures, not today\'s sky; the terminator and the moonlight on the night clouds follow the chosen moment. The earthquakes are counted here, not drawn on the globe. Earthquakes: USGS.' },
};

export function Home({ lang, places, days, onPick, onTour, onScales, when, quakes, onWhen, onShow, tree, start, live }: Props) {
  const t = T[lang];
  const [opened] = useState(() => Date.now());
  const at = new Date(when ? `${when}:00Z` : opened);
  // the sky line names Cluj: without Cluj in the list (the simple interface's list) it is left out, not computed elsewhere
  const cluj = places.find((p) => p.id === 'cluj-napoca');
  const sky = cluj ? skyAt(cluj.center[0], cluj.center[1], at) : null;
  const num = (v: number, d = 1) => v.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-GB', { maximumFractionDigits: d, minimumFractionDigits: d });
  const top = quakes[0];
  if (start) return <HomeStart lang={lang} places={places} start={start} />;
  return (
    <section className="panel home" aria-labelledby="home-title">
      <span className="eyebrow accent">{t.eyebrow}</span>
      <h1 id="home-title">{t.title}</h1>
      <p className="lead">{t.lead}</p>
      {/* 3.13: two ways in. Explore goes to the list of places below (focus on the first); Story is the tour across scales. */}
      <div className="home-entries" role="group" aria-label={t.explore} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="primary-action home-explore" style={{ width: 'auto', flex: '1 1 140px' }} onClick={() => document.querySelector<HTMLElement>('.home-place, .home .place-tree [role="treeitem"][tabindex="0"]')?.focus()}>{t.entryExplore}</button>
        {onScales && <button type="button" className="primary-action home-scales" style={{ width: 'auto', flex: '1 1 140px' }} onClick={onScales}><Play size={14} strokeWidth={1.5} aria-hidden="true" /> {t.entryStory}</button>}
      </div>
      {onScales && <p className="small muted">{t.scales}</p>}
      {tree ? tree(places) : <ul className="home-places">
        {places.map((p) => (
          <li key={p.id}>
            <button type="button" className="home-place" onClick={() => onPick(p.id)}>
              <span className="dot" aria-hidden="true" />
              <span className="name">{p.name[lang]}<small className="mono">{p.country} · {days[p.id] ?? 0} {t.days}</small></span>
              <ChevronRight size={14} strokeWidth={1.5} aria-hidden="true" />
            </button>
            {(days[p.id] ?? 0) > 0 && <button type="button" className="chip home-play-text" aria-label={`${t.tour}: ${p.name[lang]}`} title={t.tour} onClick={() => onTour(p.id)}><Play size={14} strokeWidth={1.5} aria-hidden="true" /> {t.play}</button>}
          </li>
        ))}
      </ul>}
      {live && <LiveLayersSwitch lang={lang} {...live} />}
      <section className="home-moment" aria-labelledby="moment-title">
        <h2 id="moment-title" className="eyebrow">{t.moment}</h2>
        <div className="moment-row">
          <label className="visually-hidden" htmlFor="moment-when">{t.utc}</label>
          <input id="moment-when" type="datetime-local" className="mono" value={when ?? ''} max="2050-12-31T23:59" min="1800-01-01T00:00"
            onChange={(e) => onWhen(e.target.value ? e.target.value.slice(0, 16) : undefined)} />
          <button type="button" className="chip" aria-pressed={!when} style={!when ? { color: 'var(--accent-warm)', borderColor: 'var(--accent-warm)' } : undefined} onClick={() => onWhen(undefined)}>{t.now}</button>
        </div>
        <label className="small muted" htmlFor="moment-pick">{t.pick}</label>
        <select id="moment-pick" value={MOMENTS.find((mo) => mo.when === when)?.id ?? ''} onChange={(e) => { const mo = MOMENTS.find((x) => x.id === e.target.value); if (mo) onWhen(mo.when); }}>
          <option value="">{t.choose}</option>
          {MOMENTS.map((mo) => <option key={mo.id} value={mo.id}>{mo.label[lang]}</option>)}
        </select>
        {onShow && <div className="moment-row">
          <button type="button" className="chip" onClick={() => onShow('sun')}>{t.showSun}</button>
          <button type="button" className="chip" onClick={() => onShow('moon')}>{t.showMoon}</button>
          <button type="button" className="chip" onClick={() => onShow('system')}>{t.showSystem}</button>
        </div>}
        {sky && (
          <p className="small" aria-live="polite">
            {t.moon}: {Math.round(sky.moonLit * 100)}% {t.lit}, {sky.moonUp ? t.up : t.down}. {t.over}: {sky.planets.length ? sky.planets.map((id) => LOOK[id].name[lang]).join(', ') : t.none}. {sky.sunAltitude > 0 ? t.sunUp : t.sunDown}.
          </p>
        )}
        <p className="small" aria-live="polite">
          {when ? t.quakesPast : t.quakesLive}: <strong>{quakes.length}</strong>{top ? <>; {t.strongest}: M{num(top.mag)}, {top.place}, {Math.round(top.depth)} km {t.depth}.</> : '.'}
        </p>
        {quakes.length > 1 && (
          <details className="small">
            <summary>{t.list}</summary>
            <ol className="mono">
              {quakes.slice(0, 8).map((q) => <li key={q.id}>M{num(q.mag)} · {q.place} · {Math.round(q.depth)} km · {new Date(q.time).toISOString().slice(0, 10)}</li>)}
            </ol>
          </details>
        )}
        <p className="mono small muted">{t.lights}</p>
      </section>
      {/* The line about the opening turns into the after-launch one at 09:00 Cluj time (core/launch.ts). */}
      <p className="small muted home-yours"><a href="about.html">{t.yoursOpen}</a></p>
      <p className="mono small muted credit">{startCredit(lang)}</p>
      <SiteFooter lang={lang} />
    </section>
  );
}
