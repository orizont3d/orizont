// The Play page: one panel on the left with the story's steps as cards, a row of dots, play /
// pause and back / next. Scroll, the dots, the buttons and the keyboard all drive the same step: a step chosen by a
// button scrolls the list to its card (marked as ours, so the scroll does not answer back), and a scroll by hand moves
// the camera between the steps and pauses the tour. With reduced motion the list jumps and the camera does not glide.
import { watchRibbon } from '../core/ribbon-draw';
import { profileCursor, profileStep } from '../core/height-profile';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Pause, Play, RotateCcw, SkipBack, SkipForward, X } from 'lucide-react';
import { fillNumbers, type Manifest, type Series } from '@orizont3d/data/manifest';
import { onTreeProgress } from '../core/tree-order';
import { stockCursor } from '../core/stock';
import { stepBody, stepName, type Story } from '../core/stories';
import { PROFILE, sourceInProfile, sourceNotice } from '../core/profile';
import { PUBLIC } from '../core/public-build';
import type { Lang, Place } from '../core/types';
import { progressAt } from './play-progress';
import { Chart } from './Chart';
import { withMarks } from './mark-text';
import { readCardColors } from './draw-cards';
import { cardVars, clipColors } from './clip-theme';
import { storyViews, type StepView } from '../core/step-view';
import { dataUrl } from '@orizont3d/data/data';
import { STORY_BLOCKS_FLAG } from '../core/story-blocks-flag';
import { ScrollBlocksStory } from './ScrollBlocksStory';
import { WhyThisMap } from './WhyThisMap';
import { media } from '../core/breakpoints';
import { StoryLegend, type StoryLegendData } from './StoryLegend';

import { text, catalogPair } from '../i18n';
/** `ending`: the last step is done and the clip's ending plays (ui/ClipPreview.tsx). */
/** `held`: the Play preview's own pause (the clip held, the interface still aside); `into`: seconds into the step then. */
export interface PlayState { step: number; paused: boolean; ending?: boolean; held?: boolean; into?: number }

interface Props {
  story: Story;
  lang: Lang;
  manifest: Manifest | null;
  /** The story's place: a chart from one of its own sources follows the profile and carries the source's notice. */
  place?: Place;
  reducedMotion: boolean;
  step: number;
  paused: boolean;
  /** A step chosen by a dot, a button or a key. */
  onStep: (i: number) => void;
  /** Scroll mode (`mode=scroll`): Space is a page down, one step on (Shift+Space one back), as in any page that scrolls;
   *  in the tour Space plays and pauses. */
  scroll?: boolean;
  /** A scroll by hand: progress in steps (fractional) and the step closest to the middle. */
  onScroll: (progress: number, step: number) => void;
  onTogglePlay: () => void;
  onExit: () => void;
  /** E6: set once the reader has moved the map by hand on this step; the active card then offers the step's own view
   *  again (the camera only: no source, layer or theme is made again). */
  onBackToStep?: () => void;
  /** The "Layers and legend" box at the top right (ui/StoryLegend.tsx), with what the app gives it; absent in Video
   *  (the clip draws its own legend). After the page's head, before its cards, for the keyboard. */
  legend?: StoryLegendData;
}

const T = catalogPair('playStory');

/** A phone or a portrait tablet: the reader is a bottom sheet under 840 px. From 840 px, a landscape tablet or a
 *  small laptop, it is the side panel, as on a desktop. */
const NARROW = media('--below-expanded');
/** The Back the last sheet's cleanup is about to take (one task later), so a remount of the same story can cancel it. */
let pendingBack: { id: string; timer: number } | null = null;

function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(NARROW).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(NARROW);
    if (!mq) return;
    const on = () => setNarrow(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return narrow;
}

/** The story's panel. With `?f=story-blocks` (core/story-blocks-flag.ts, off by default) a story read by scrolling is
 *  the story-blocks sidecar instead (ui/ScrollBlocksStory.tsx); otherwise the cards, as before. */
export function PlayStory(p: Props) {
  if (STORY_BLOCKS_FLAG.enabled && p.scroll) return <ScrollBlocksStory story={p.story} lang={p.lang} step={p.step} reducedMotion={p.reducedMotion} onStep={p.onStep} />;
  return <PlayStoryCards {...p} />;
}

function PlayStoryCards({ story, lang, manifest, place, reducedMotion, step, paused, scroll, onStep, onScroll, onTogglePlay, onExit, onBackToStep, legend }: Props) {
  const t = T[lang];
  const list = useRef<HTMLDivElement>(null);
  const dots = useRef<HTMLOListElement>(null);
  const ours = useRef(false);
  const fromScroll = useRef(-1);
  const [scrolled, setScrolled] = useState(false);
  // A nonmodal bottom sheet of two heights (compact ~35 %, tall ~75 %: the map stays alive above it), a visible close,
  // and the phone's Back button leaves Play (one history entry while it plays) instead of leaving the site. On every
  // width, so the browser's Back is the same way out as the corner's "Map" and Escape.
  const narrow = useNarrow();
  const [tall, setTall] = useState(false);
  const dragFrom = useRef<number | null>(null);
  const dragged = useRef(false);
  useEffect(() => {
    let popped = false;
    // A remount of the same story right after its cleanup (React's development double mount, a fast reopen) keeps the
    // entry it already has: the cleanup's Back waits one task, and this cancels it.
    if (pendingBack?.id === story.id) { window.clearTimeout(pendingBack.timer); pendingBack = null; }
    else window.history.pushState({ odPlay: story.id }, '');
    // A pop that lands on this story's own entry is not a Back past it: React's development double mount goes back once
    // (its cleanup) after the second mount has pushed, and leaving Play then would close a story that was just opened.
    const onPop = (e: PopStateEvent) => { if ((e.state as { odPlay?: string } | null)?.odPlay === story.id) return; popped = true; onExit(); };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      if (popped) return;
      const timer = window.setTimeout(() => { pendingBack = null; window.history.back(); }, 0);
      pendingBack = { id: story.id, timer };
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story.id]);
  const n = story.steps.length;
  const idOf = (i: number) => `pas-${story.id}-${i}`;
  // A step's name with its figures filled (a text that starts with a figure read " stops in the city" without them).
  // Each card shows what the clip shows on that step, resolved once for both (core/step-view.ts): the step's lines,
  // its legend, its figure and cards, its picture, and the ending after the last.
  const views = useMemo(() => storyViews(story, lang, manifest), [story, lang, manifest]);
  const fill = (x: string) => fillNumbers(x, manifest, lang);
  const nameOf = (st: Story['steps'][number]) => stepName(st.title ? st : { ...st, text: { ...st.text, [lang]: fillNumbers(st.text[lang], manifest, lang) } }, lang);

  // The cards in the clip's colours (ui/clip-theme.ts), read again when the theme writes its tokens on the page.
  const [vars, setVars] = useState<Record<string, string>>({});
  useEffect(() => {
    const read = () => {
      const next = cardVars(clipColors(readCardColors()));
      setVars((prev) => (Object.keys(next).every((k) => prev[k] === next[k]) ? prev : next));
    };
    read();
    const watch = new MutationObserver(read);
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'class'] });
    return () => watch.disconnect();
  }, []);

  // A step chosen elsewhere: bring its card to the middle of the list.
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    if (fromScroll.current === step) return;
    const card = el.querySelector<HTMLElement>(`#${CSS.escape(idOf(step))}`);
    if (!card) return;
    ours.current = true;
    const top = card.offsetTop - (el.clientHeight - card.offsetHeight) / 2;
    el.scrollTo({ top, behavior: reducedMotion ? 'auto' : 'smooth' });
    // Ours until the glide has arrived, or the visitor's hand takes the list (wheel, touch, pointer): a fixed 1.2 s let a
    // slow glide (a busy page loading the map) land as a scroll "by hand", which paused the tour that had just started.
    const at = Math.max(0, Math.min(top, el.scrollHeight - el.clientHeight));
    const done = () => { ours.current = false; };
    // The last scroll event is read a frame later (below): the glide ends after that read, not before it.
    const landed = () => { window.setTimeout(done, 80); };
    const glide = () => { if (Math.abs(el.scrollTop - at) <= 1) landed(); };
    const hand = ['wheel', 'touchstart', 'pointerdown'] as const;
    el.addEventListener('scroll', glide, { passive: true });
    el.addEventListener('scrollend', landed, { once: true });
    for (const e of hand) el.addEventListener(e, done, { passive: true, once: true });
    const timer = window.setTimeout(done, 4000);
    return () => { window.clearTimeout(timer); done(); el.removeEventListener('scroll', glide); el.removeEventListener('scrollend', landed); for (const e of hand) el.removeEventListener(e, done); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, story.id, reducedMotion]);

  // Roving focus on the dots: when the step changes while a dot has the focus, the focus follows the current dot.
  useEffect(() => {
    const row = dots.current;
    if (row && row.contains(document.activeElement)) row.querySelector<HTMLButtonElement>('button.current')?.focus();
  }, [step]);

  // A scroll by hand: report the progress.
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    let raf = 0;
    const read = () => {
      raf = 0;
      if (ours.current) return;
      const cards = Array.from(el.querySelectorAll<HTMLElement>('section.play-card'));
      const p = progressAt(el.scrollTop + el.clientHeight / 2, cards.map((c) => c.offsetTop + c.offsetHeight / 2));
      const s = Math.round(p);
      fromScroll.current = s;
      setScrolled(true);
      onScroll(reducedMotion ? s : p, s);
    };
    const onEvent = () => { if (!raf) raf = requestAnimationFrame(read); };
    el.addEventListener('scroll', onEvent, { passive: true });
    return () => { el.removeEventListener('scroll', onEvent); if (raf) cancelAnimationFrame(raf); };
  }, [story.id, reducedMotion, onScroll]);

  // The keyboard, anywhere on the page except in a field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.closest('input, textarea, select, [contenteditable="true"]'))) return;
      const go = (i: number) => { e.preventDefault(); fromScroll.current = -1; onStep(Math.max(0, Math.min(n - 1, i))); };
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'PageDown') go(step + 1);
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'PageUp') go(step - 1);
      else if (e.key === 'Home') go(0);
      else if (e.key === 'End') go(n - 1);
      else if (e.key === ' ' && !(target && target.closest('button, a'))) { if (scroll) go(step + (e.shiftKey ? -1 : 1)); else { e.preventDefault(); onTogglePlay(); } }
      else if (e.key === 'Escape') onExit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, n, scroll, onStep, onTogglePlay, onExit]);

  const choose = (i: number) => { fromScroll.current = -1; onStep(i); };
  const label = story.day > 0 ? `${t.day} ${String(story.day).padStart(2, '0')} · ${story.challenge}` : story.challenge;
  return (
    <aside className={`play-story${narrow ? ` is-sheet${tall ? ' is-tall' : ' is-compact'}` : ''}`} aria-label={story.title[lang]} style={vars}>
      <header className="play-head panel">
        {narrow && (
          <button type="button" className="play-grip" aria-label={tall ? t.shorter : t.taller} aria-expanded={tall}
            onPointerDown={(e) => { dragFrom.current = e.clientY; dragged.current = false; }}
            onPointerUp={(e) => { const from = dragFrom.current; dragFrom.current = null; if (from === null) return; const dy = from - e.clientY; if (Math.abs(dy) > 30) { dragged.current = true; setTall(dy > 0); } }}
            onClick={() => { if (dragged.current) { dragged.current = false; return; } setTall((v) => !v); }}><span aria-hidden="true" /></button>
        )}
        {/* The way out is the corner's "Map" (ui/PlayCorner.tsx), the same in Story and Video */}
        {narrow && <button type="button" className="play-close" aria-label={t.close} title={t.close} onClick={onExit}><X size={20} strokeWidth={1.5} aria-hidden="true" /></button>}
        <span className="eyebrow accent">{label}</span>
        <h2>{story.title[lang]}</h2>
        {/* The day's cartographic decision, quoted, behind a small "Why this map?" (closed again for another story) */}
        <WhyThisMap key={story.id} storyId={story.id} lang={lang} />
        {/* A sequence of steps, not tabs (WCAG 4.1.2): a navigation with a list of buttons, the current one aria-current="step".
            Tab reaches the current dot (the others stay out of the Tab order, the arrows move on), Enter / Space chooses. */}
        <nav aria-label={t.steps}>
          <ol ref={dots} className="play-dots" role="list">
            {story.steps.map((st, i) => (
              <li key={i}>
                <button type="button" aria-current={i === step ? 'step' : undefined} tabIndex={i === step ? 0 : -1}
                  className={i < step ? 'done' : i === step ? 'current' : ''} title={nameOf(st)} aria-label={`${i + 1} ${t.of} ${n}: ${nameOf(st)}`}
                  onClick={() => choose(i)} />
              </li>
            ))}
          </ol>
        </nav>
        <div className="play-controls">
          <button type="button" className="icon-button" onClick={() => choose(Math.max(0, step - 1))} disabled={step === 0} aria-label={t.prev} title={t.prev}><SkipBack size={14} strokeWidth={1.5} aria-hidden="true" /></button>
          <button type="button" className={`play-toggle${paused ? '' : ' is-playing'}`} onClick={onTogglePlay} aria-pressed={!paused}>
            {paused ? <Play size={13} strokeWidth={1.5} aria-hidden="true" /> : <Pause size={13} strokeWidth={1.5} aria-hidden="true" />} {paused ? t.play : t.pause}
          </button>
          <button type="button" className="icon-button" onClick={() => choose(Math.min(n - 1, step + 1))} disabled={step === n - 1} aria-label={t.next} title={t.next}><SkipForward size={14} strokeWidth={1.5} aria-hidden="true" /></button>
          <span className="mono small muted play-count" aria-live="polite">{String(step + 1).padStart(2, '0')} / {String(n).padStart(2, '0')}</span>
        </div>
        <p className="visually-hidden">{scroll ? t.keysScroll : t.keys}</p>
      </header>
      {legend && <StoryLegend story={story} step={step} lang={lang} manifest={manifest} view={views[Math.min(step, n - 1)]} {...legend} />}
      <div ref={list} className="play-list" tabIndex={0} role="region" aria-label={t.cards}>
        {story.steps.map((st, i) => (
          // Every step's text stays readable: the cards are all on screen in the scroll, so none is hidden from a
          // screen reader; the current one is marked with aria-current.
          <section key={i} id={idOf(i)} className={`play-card${i === step ? ' is-active' : ''}`} aria-current={i === step ? 'step' : undefined}>
            <div className="play-card-inner panel">
              <span className="mono step-no">{String(i + 1).padStart(2, '0')} / {String(n).padStart(2, '0')}</span>
              {i === step && onBackToStep && <button type="button" className="text-button play-back-view" onClick={onBackToStep}><RotateCcw size={14} strokeWidth={1.5} aria-hidden="true" /> {W[lang].backView}</button>}
              {views[i] && <StepKicker v={views[i]} fill={fill} />}
              <h3>{nameOf(st)}</h3>
              <p>{withMarks(fillNumbers(stepBody(st, lang), manifest, lang), st, lang, i === step)}</p>
              {(() => {
                const [layer, id] = (st.chart ?? '').split('.');
                const sr = st.chart ? manifest?.[layer]?.series?.find((x) => x.id === id) : undefined;
                // A chart from a place source (the MTA timetable) is shown on PUBLIC with its non-commercial notice.
                const own = place?.sources[layer] ? place : undefined;
                const notice = own ? sourceNotice(own, layer, lang) : null;
                const chart = !sr || (own && !sourceInProfile(own, layer, PROFILE)) ? null
                  : <><TreeChart series={sr} lang={lang} still={reducedMotion} /><ChartTable series={sr} lang={lang} caption={t.table} />{notice && <p className="small muted">{notice}</p>}</>;
                const v = views[i];
                // The card keeps its title, its text, one figure or chart; the rest (the clip's short lines, its
                // cards, its picture, a second number) under a disclosure, closed. The private build shows every
                // element.
                if (!PUBLIC || !v) return <>{v && <StepElements v={v} st={st} lang={lang} fill={fill} />}{chart}</>;
                const chartFirst = !!chart && !st.figure;
                const extra = hasMore(v, st) || (!!chart && !chartFirst);
                return <>
                  <StepElements v={v} st={st} lang={lang} fill={fill} part="main" />
                  {chartFirst && chart}
                  {extra && <details className="play-more"><summary>{W[lang].more}</summary>
                    <StepElements v={v} st={st} lang={lang} fill={fill} part="more" />
                    {!chartFirst && chart}
                  </details>}
                </>;
              })()}
              {views[i]?.ending && <StepEnding v={views[i]} lang={lang} fill={fill} />}
            </div>
          </section>
        ))}
      </div>
      {!scrolled && step === 0 && <p className="play-hint mono" aria-hidden="true">{t.hint} <ChevronDown size={12} strokeWidth={1.5} /></p>}
    </aside>
  );
}

const W = {
  ro: { more: 'Mai multe despre acest pas', backView: 'Înapoi la vederea pasului', lines: 'Liniile clipului', end: 'Final', noImage: 'Imaginea nu este disponibilă.', film: 'Filmul nu apare aici.' },
  en: { more: 'More about this step', backView: 'Back to this step\'s view', lines: 'The clip\'s lines', end: 'The ending', noImage: 'Image not available.', film: 'Film not shown here.' },
};

/** A step's picture in the card. A file that did not load (404, a blocked or broken file) is a short text, never a broken
 *  image icon; a film (.mp4 / .webm) is not an <img> at all (the clip plays it, ui/clip-images.ts), so the card says so. */
const FILM = /\.(mp4|webm)$/i;
export function StepPicture({ src, alt, credit, lang }: { src: string; alt: string; credit?: string; lang: Lang }) {
  const w = W[lang];
  const [failed, setFailed] = useState(false);
  const film = FILM.test(src);
  if (film || failed) return <p className="play-image-missing small muted">{film ? w.film : w.noImage}</p>;
  return <figure className="play-image"><img src={dataUrl(src)} alt={alt} loading="lazy" onError={() => setFailed(true)} /><figcaption className="small muted">{credit}</figcaption></figure>;
}

/** The small labels over a step's title, as the clip carries them (its chapter, its tag, its information line). */
function StepKicker({ v, fill }: { v: StepView; fill: (t: string) => string }) {
  const parts = [v.texts.chapter, v.texts.eyebrow, v.texts.info].filter((x): x is string => !!x);
  return parts.length ? <span className="mono small muted play-kicker">{parts.map(fill).join(' · ')}</span> : null;
}

/** The step's picture, when it is a file (not a clip's own drawing). */
const pictureOf = (st: Story['steps'][number]) => (st.image && !/^[a-z-]+:/.test(st.image.src) ? st.image : undefined);
/** Whether a step has anything for "More about this step": its use line, its short lines, its cards, its picture. */
const hasMore = (v: StepView, st: Story['steps'][number]) => !!v.texts.use || v.texts.short.length > 0 || !!st.kitCard || !!pictureOf(st) || (!!st.figure && !!(v.texts.chartHeadline || v.texts.chartDek));

/** What the clip shows on the step besides its text: its short lines, its figure, its cards, its picture. `part`:
 *  'main' the figure and the chart's title; 'more' the rest. */
function StepElements({ v, st, lang, fill, part = 'all' }: { v: StepView; st: Story['steps'][number]; lang: Lang; fill: (t: string) => string; part?: 'all' | 'main' | 'more' }) {
  const w = W[lang];
  const fig = st.figure, kit = st.kitCard, img = pictureOf(st);
  const main = part !== 'more', more = part !== 'main';
  return (
    <>
      {more && v.texts.use && <p className="small muted">{fill(v.texts.use)}</p>}
      {more && v.texts.short.length > 0 && <ul className="play-lines" aria-label={w.lines}>{v.texts.short.map((ln, k) => <li key={k}>{fill(ln)}</li>)}</ul>}
      {main && fig && <p className="play-figure"><strong>{fill(fig.value)}</strong> {fill(fig.unit[lang])} <span className="muted">{fill(fig.label[lang])}</span></p>}
      {more && kit && (kit.kind === 'open'
        ? <div className="play-kit">{kit.headline && <strong>{fill(kit.headline[lang])}</strong>}{kit.dek && <p className="small muted">{fill(kit.dek[lang])}</p>}</div>
        : <ul className="play-kit">{(kit.items ?? []).map((it, k) => <li key={k}><strong>{fill(it.value)}</strong> {fill(it.label[lang])}</li>)}</ul>)}
      {more && img && <StepPicture key={img.src} src={img.src} alt={img.alt[lang]} credit={img.credit} lang={lang} />}
      {/* the chart's title goes with the chart: first when the step has no figure, else under "More" */}
      {(part === 'all' || (part === 'main') === !fig) && (v.texts.chartHeadline || v.texts.chartDek) && <p className="small">{v.texts.chartHeadline && <strong>{fill(v.texts.chartHeadline)}</strong>} {v.texts.chartDek && <span className="muted">{fill(v.texts.chartDek)}</span>}</p>}
    </>
  );
}

/** The clip's ending, after its last step: the day's objective. */
function StepEnding({ v, lang, fill }: { v: StepView; lang: Lang; fill: (t: string) => string }) {
  const e = v.ending;
  if (!e) return null;
  return (
    <div className="play-ending" role="note" aria-label={W[lang].end}>
      <p className="small">{fill(e.objective)}</p>
    </div>
  );
}

/** A step's chart; the trees' mapped-by-year series (a stock, the OSM trees on 1 January) as a cumulative step line
 *  that grows with the bloom of the trees: to the year the bloomed share has reached (core/tree-order.ts,
 *  core/stock.ts); in full under reduced motion. */
function TreeChart({ series, lang, still }: { series: Series; lang: Lang; still: boolean }) {
  const [k, setK] = useState<number | null>(null);
  useEffect(() => (series.id === 'mapped_by_year' && !still ? onTreeProgress(setK) : undefined), [series.id, still]);
  // The height profile along the line, grown to the ribbon's head (core/profile.ts), as the clip.
  const [head, setHead] = useState<number | null>(null);
  useEffect(() => (series.form === 'profile' && !still ? watchRibbon((d) => setHead(d?.k ?? null)) : undefined), [series.form, still]);
  if (series.form === 'profile') return <Chart series={{ ...series, cursor: still ? undefined : profileCursor(profileStep(head), series.values.length) }} lang={lang} />;
  if (series.id === 'built_ha_by_epoch') return <Chart series={{ ...series, form: 'stock', epochs: true }} lang={lang} />;
  if (series.id !== 'mapped_by_year') return <Chart series={series} lang={lang} />;
  return <Chart series={{ ...series, form: 'stock', cursor: k !== null && !still ? stockCursor(k, series.values) : undefined }} lang={lang} />;
}

/** The chart's values as a table for a screen reader (the drawing is one image): a row per x, a column per series. */
function ChartTable({ series, lang, caption }: { series: Series; lang: Lang; caption: string }) {
  const head = { years: { ro: 'An', en: 'Year' }, hours: { ro: 'Oră', en: 'Hour' } }[series.kind as 'years' | 'hours']?.[lang] ?? (text(lang, 'story.category'));
  const loc = lang === 'ro' ? 'ro-RO' : 'en-US';
  const f = (v: number | string | null | undefined) => (typeof v === 'number' ? v.toLocaleString(loc, { maximumFractionDigits: 1 }) : v ?? '-');
  const unit = series.unit ? ` (${series.unit})` : '';
  // Small multiples hold a column per unit; every other form one (or two) series on the same x.
  const cols = series.form === 'multiples' && series.units?.length
    ? series.units.map((u) => ({ head: u.name, values: u.values }))
    : [{ head: `${series.label[lang]}${unit}`, values: series.values }, ...(series.values2 ? [{ head: `${series.label2?.[lang] ?? ''}${unit}`, values: series.values2 }] : []), ...(series.from ? [{ head: `${series.moments?.[0] ?? ''}${unit}`, values: series.from }] : [])];
  return (
    <table className="visually-hidden">
      <caption>{`${caption}: ${series.label[lang]}`}</caption>
      <thead><tr><th scope="col">{head}</th>{cols.map((c, k) => <th key={k} scope="col">{c.head}</th>)}</tr></thead>
      <tbody>{series.x.map((x, i) => <tr key={i}><th scope="row">{String(x)}</th>{cols.map((c, k) => <td key={k}>{f(c.values[i])}</td>)}</tr>)}</tbody>
    </table>
  );
}
