// The left rail: the place's stories as a mission list. Explore shows a day's view; Play runs its tour, and the
// panel then shows the day, its title, its question and the step counter.
import { EmptyState } from './EmptyState';
import { Suspense, useEffect, useRef, useState } from 'react';
import { BookOpen, Presentation, Check, ChevronRight, GalleryHorizontal, LayoutGrid, Play, Search } from 'lucide-react';
import { stepName, type Story } from '../core/stories';
import { clockLength, spokenLength, storySeconds } from '../core/story-length';
import { simpleUiOn } from '../core/ui-simple';
import { storyCountText } from '../core/start-stories';
import { PUBLIC } from '../core/public-build';
import { rememberPlayTrigger, takePlayTrigger } from '../core/play-focus';
import type { OdModule } from '../core/module';
import type { Lang, Theme } from '../core/types';
import type { Outline } from '../core/boundary';
import { MiniMap } from './MiniMap';
import { readLastStory, saveLastStory } from '../core/last-story';
import { doneFromStory, pendingFromStory } from '../core/from-story';

import { thumbs } from './story-thumbs';
import { DayStrip } from './DayStrip';
import { lazyRetry as lazy } from '@orizont3d/data/load-retry';
import { StoryCartouche } from './StoryCartouche';
import type { ClujSlideFx } from './clip-overlay/cluj-slide';
import type { ProjectionExplorerFx } from './clip-overlay/projection-explorer-draw';
import { StoryboardGrid } from './StoryboardGrid';
import { stills } from './storyboard-stills';
import type { PlayState } from './PlayStory';

import { catalogPair } from '../i18n';
import { dayNumber } from '../core/stack916';

// Two story effects of the reader (the projections' explorer, the slide to the Equator) load with the step that shows
// them, not with the app.
const ProjectionExplorer = lazy(() => import('./ProjectionExplorer').then((m) => ({ default: m.ProjectionExplorer })));
const ClujSlideCard = lazy(() => import('./ClujSlideCard').then((m) => ({ default: m.ClujSlideCard })));
const G = { en: { start: 'Start with', more: 'More map stories' }, ro: { start: 'Începe cu', more: 'Alte povești pe hartă' } };
interface Props {
  /** The stories of this place. */
  stories: Story[];
  /** Every story, for the 'all places' filter; opening one switches the place. */
  allStories: Story[];
  placeNames: Record<string, string>;
  lang: Lang;
  placeName: string;
  modules: Record<string, OdModule>;
  theme: Theme;
  outline: Outline | null;
  /** Stories opened before on this browser. */
  unlocked: Set<string>;
  /** Stories whose tour was played on this browser. */
  played: Set<string>;
  active?: Story;
  play: PlayState | null;
  onExplore: (s: Story) => void;
  onPlay: (s: Story) => void;
  /** A row's Play: the story opens as Story, its page step by step; without it, `onPlay`. */
  onOpenStory?: (s: Story) => void;
  /** Scroll mode: read the story step by step. */
  onRead?: (s: Story) => void;
  /** The same story as slides, the presentation mode (element 4). */
  onPresent?: (s: Story) => void;
  onStop: () => void;
  onStep: (i: number) => void;
  /** The active modules, for the layer chips of the story. */
  activeIds: string[];
  onToggleModule: (id: string, on: boolean) => void;
}

const T = catalogPair('storyPanel');

/** Length of the tour as m:ss. */

export function StoryPanel({ stories, allStories, placeNames, lang, placeName, modules, theme, outline, unlocked, played, active, play, onExplore, onPlay, onOpenStory, onRead, onPresent, onStop, onStep, activeIds, onToggleModule }: Props) {
  const t = T[lang];
  const [scope, setScope] = useState<'place' | 'all'>('place');
  const [query, setQuery] = useState('');
  const [strip, setStrip] = useState(false);
  const [board, setBoard] = useState(false);
  // The search matches both languages, without diacritics: "copaci" finds Trees on the English interface too.
  const fold = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const q = fold(query.trim());
  const hay = (s: Story) => fold(`${s.day} ${s.title.ro} ${s.title.en} ${s.challenge} ${s.modules.map((id) => `${modules[id]?.title.ro ?? ''} ${modules[id]?.title.en ?? ''}`).join(' ')}`);
  const shown = (scope === 'all' ? allStories : stories).filter((s) => !q || hay(s).includes(q));
  const playing = !!(play && active);
  // 3.12: the list opens on the last story opened here, marked; the focus is left where it is. Back from a story's page
  // ("← Stories", `from-story`, core/from-story.ts) the list opens on that story, marked, its row focused.
  const [last, setLast] = useState<string | null>(() => pendingFromStory() ?? readLastStory());
  const list = useRef<HTMLElement | null>(null);
  const setList = (el: HTMLElement | null) => { list.current = el; };
  const first = useRef(last);
  useEffect(() => {
    if (!first.current) return;
    const row = [...(list.current?.querySelectorAll<HTMLElement>('li[data-story]') ?? [])].find((el) => el.dataset.story === first.current);
    row?.scrollIntoView?.({ block: 'center' });
    // Once, when the list first shows: opening another story must not make the list jump under the pointer.
  }, [playing]);
  const explore = (s: Story) => { saveLastStory(s.id); setLast(s.id); onExplore(s); };
  const playOne = (s: Story, from: 'play' | 'row' = 'play') => { saveLastStory(s.id); setLast(s.id); rememberPlayTrigger(s.id, from); (onOpenStory ?? onPlay)(s); };
  const openRow = (s: Story) => (PUBLIC ? playOne(s, 'row') : explore(s));
  // Back from a story's page: its row in view and focused, once (a direct link to the story too: no history needed)
  useEffect(() => {
    const id = pendingFromStory();
    if (!id) return;
    saveLastStory(id);
    const raf = requestAnimationFrame(() => {
      const b = [...(list.current?.querySelectorAll<HTMLElement>('[data-row]') ?? [])].find((x) => x.dataset.row === id);
      if (!b) return;
      b.scrollIntoView?.({ block: 'center' });
      b.focus({ preventScroll: true });
      doneFromStory();
    });
    return () => cancelAnimationFrame(raf);
  }, []);
  useEffect(() => {
    const t = takePlayTrigger();
    if (!t) return;
    const attr = t.from === 'row' ? 'row' : 'play';
    requestAnimationFrame(() => [...(list.current?.querySelectorAll<HTMLElement>(`[data-${attr}]`) ?? [])].find((b) => b.dataset[attr] === t.id)?.focus());
  }, []);
  return (
    <aside className="panel stories" aria-labelledby="povesti-titlu">
      <div className="panel-heading">
        <span className="eyebrow">{t.eyebrow}</span>
        <h2 id="povesti-titlu">{placeName}</h2>
        <p className="mono small">{storyCountText(stories.length, lang)}</p>
        {!PUBLIC && <button type="button" className="text-button" aria-pressed={strip} onClick={() => setStrip(!strip)}><GalleryHorizontal size={13} strokeWidth={1.5} aria-hidden="true" /> {t.strip}</button>}
      </div>
      {strip && <DayStrip stories={allStories} place={stories[0]?.place ?? ''} placeNames={placeNames} lang={lang} active={active} onOpen={(s) => explore(s)} onClose={() => setStrip(false)} />}
      {!PUBLIC && active && <button type="button" className="text-button" aria-pressed={board} aria-expanded={board} onClick={() => setBoard(!board)}><LayoutGrid size={13} strokeWidth={1.5} aria-hidden="true" /> {t.board}</button>}
      {board && active && <StoryboardGrid story={active} lang={lang} stills={stills} current={play ? play.step : undefined} />}
      {/* the simple interface (study L11): "Explore" is the mode only; here the first button is the story's Overview */}
      {!PUBLIC && <div className="segmented" role="group" aria-label={`${simpleUiOn() ? t.overview : t.explore} / ${t.play}`}>
        <button type="button" className={playing ? '' : 'is-active'} aria-pressed={!playing} onClick={onStop}>{simpleUiOn() ? t.overview : t.explore}</button>
        <button type="button" className={playing ? 'is-active' : ''} aria-pressed={playing} disabled={!active} onClick={() => active && onPlay(active)}>{t.play}</button>
        {onRead && <button type="button" disabled={!active} onClick={() => active && onRead(active)} title={t.read}><BookOpen size={12} strokeWidth={1.5} aria-hidden="true" /> {t.readShort}</button>}
        {onPresent && <button type="button" disabled={!active} onClick={() => active && onPresent(active)} title={t.present}><Presentation size={12} strokeWidth={1.5} aria-hidden="true" /> {t.presentShort}</button>}
      </div>}
      {playing && active && play ? (
        <div className="play-view" aria-live="polite">
          {!PUBLIC && <span className="eyebrow">{t.day} {String(active.day).padStart(2, '0')}</span>}
          <h3>{active.title[lang]}</h3>
          <p>{active.objective[lang]}</p>
          <p className="mono step-counter">[ {String(play.step + 1).padStart(2, '0')} / {String(active.steps.length).padStart(2, '0')} ]</p>
          <div className="layer-chips" role="group" aria-label={t.layers}>
            {active.modules.map((id) => modules[id]).filter(Boolean).map((mod) => {
              const on = activeIds.includes(mod.id);
              return <button key={mod.id} type="button" className="chip layer-chip" aria-pressed={on} onClick={() => onToggleModule(mod.id, !on)}><span className="dot" style={{ background: mod.legend(theme)[0]?.color ?? theme.palette.accent }} aria-hidden="true" />{mod.title[lang]}</button>;
            })}
          </div>
          <ol className="step-list" aria-label={t.steps}>
            {active.steps.map((st, i) => (
              <li key={i} className={i === play.step ? 'is-current' : i < play.step ? 'is-done' : ''} aria-current={i === play.step ? 'step' : undefined}>
                <button type="button" onClick={() => onStep(i)}><span className="mono">{String(i + 1).padStart(2, '0')}</span> {stepName(st, lang)}</button>
              </li>
            ))}
          </ol>
          {(() => { const ex = (active.steps[play.step]?.fx as { projectionExplorer?: ProjectionExplorerFx } | undefined)?.projectionExplorer;
            return ex && ex.enabled !== false ? <Suspense fallback={null}><ProjectionExplorer fx={ex} lang={lang} ui={theme.fonts?.ui ?? 'Inter, system-ui, sans-serif'} ink={theme.palette.ink} /></Suspense> : null; })()}
          {(() => { const cs = (active.steps[play.step]?.fx as { clujSlide?: ClujSlideFx } | undefined)?.clujSlide;
            // The slide to the Equator on its own Story step (clip: false); the clip's steps keep it off
            return cs && cs.enabled !== false && active.steps[play.step]?.clip === false ? <Suspense fallback={null}><ClujSlideCard fx={cs} place={active.place} lang={lang} ui={theme.fonts?.ui ?? 'Inter, system-ui, sans-serif'} /></Suspense> : null; })()}
          {/* The Story's cartouche (zone / subject / date / source, the basil leaf) and the step's photo, never in the clip */}
          {(active.cartouche || active.steps[play.step]?.photoCard || active.steps[play.step]?.recipeCard || !!(active.steps[play.step] as { storyNote?: unknown } | undefined)?.storyNote) && <StoryCartouche story={active} step={active.steps[play.step]} lang={lang} />}
          <button type="button" className="text-button" onClick={onStop}>{t.back}</button>
        </div>
      ) : (
        <>
          {!PUBLIC && <div className="story-filters">
            <div className="segmented small" role="group" aria-label={t.scope}>
              <button type="button" className={scope === 'place' ? 'is-active' : ''} aria-pressed={scope === 'place'} onClick={() => setScope('place')}>{placeName}</button>
              <button type="button" className={scope === 'all' ? 'is-active' : ''} aria-pressed={scope === 'all'} onClick={() => setScope('all')}>{t.all}</button>
            </div>
            <label className="search-field"><Search size={13} strokeWidth={1.5} aria-hidden="true" /><input type="search" value={query} placeholder={t.search} aria-label={t.search} onChange={(e) => setQuery(e.target.value)} /></label>
          </div>}
        {(() => {
          const row = (s: Story, _at: number) => {
            const selected = s.id === active?.id;
            const done = unlocked.has(s.id);
            const toured = played.has(s.id);
            const keywords = s.modules.map((id) => modules[id]?.title[lang]).filter(Boolean).slice(0, 3).join(' • ');
            const color = modules[s.modules[0]]?.legend(theme)[0]?.color ?? theme.palette.accent;
            return (
              <li key={s.id} data-story={s.id} data-last={s.id === last ? 'true' : undefined} style={s.id === last ? { boxShadow: 'inset 3px 0 0 var(--accent-graphic)' } : undefined} className={`${selected ? 'selected' : ''} ${done ? 'is-unlocked' : ''} ${toured ? 'is-played' : ''}`} aria-current={selected ? 'true' : undefined}>
                {/* The thumbnail is the Play button, a round Play on it; the text beside it is the row's own button (title and sentence on two lines at most, then one meta line: number · length · seen) */}
                <button type="button" className="story-play" data-play={s.id} aria-label={`${t.playOne}: ${s.title[lang]}`} onClick={() => playOne(s)}>
                  {thumbs[s.id] ? <img className="thumb" src={thumbs[s.id]} alt="" width={112} height={70} loading="lazy" decoding="async" /> : <MiniMap outline={outline} cam={s.steps[0].cam} color={color} width={112} height={70} />}
                  <span className="story-play-dot" aria-hidden="true"><Play size={18} strokeWidth={2} /></span>
                  <span className="visually-hidden">{t.play}</span>
                </button>
                <button type="button" className="story-row" data-row={s.id} onClick={() => openRow(s)}>
                  <strong>{s.title[lang]}{s.id === last && <span className="visually-hidden">{` (${t.lastOpened})`}</span>}</strong>
                  <span className="keywords">{PUBLIC ? (s.objective?.[lang] ?? '') : `${scope === 'all' ? `${placeNames[s.place] ?? s.place} • ` : ''}${keywords}`}</span>
                  <small className="mono story-meta">
                    <b className="mono">{dayNumber(s.day)}{selected && <ChevronRight size={12} strokeWidth={2} aria-hidden="true" />}</b>
                    <span className="story-meta-sep" aria-hidden="true">·</span>
                    <span><span aria-hidden="true">{clockLength(storySeconds(s.steps))}</span><span className="visually-hidden">{spokenLength(storySeconds(s.steps), lang)}</span></span>
                    {done && <><span className="story-meta-sep" aria-hidden="true">·</span><span className="story-seen"><Check size={11} strokeWidth={2} aria-hidden="true" /> {toured ? t.played : t.seen}</span></>}
                  </small>
                </button>
              </li>
            );
          };
          if (PUBLIC && !query && shown.length > 3) return (
            <div className="story-groups" ref={setList}>
              <h3 className="story-group-h">{G[lang].start}</h3>
              <ol className="story-list">{shown.slice(0, 3).map((x, i) => row(x, i))}</ol>
              <h3 className="story-group-h">{G[lang].more}</h3>
              <ol className="story-list" start={4}>{shown.slice(3).map((x, i) => row(x, i + 3))}</ol>
            </div>
          );
          return (
        <ol className="story-list" ref={setList}>
          {shown.length === 0 && <EmptyState as="li" title={t.none} hint={t.noneHint} action={query ? { label: t.clear, onClick: () => setQuery('') } : scope === 'place' ? { label: t.all, onClick: () => setScope('all') } : undefined} />}
          {shown.map((x, i) => row(x, i))}
        </ol>
          );
        })()}
        </>
      )}
    </aside>
  );
}
