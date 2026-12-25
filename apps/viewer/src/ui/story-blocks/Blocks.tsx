// The four blocks on the page. The map is the host's (`renderMap`): a block says what the map shows (the resolved
// step's camera and layers, a side of the swipe, the timeline's filter) and the host draws it; no MapLibre here. Each
// block is operable from the keyboard, names its controls, announces its value, and keeps a text form of what the
// map shows (the sidecar's panels, the tour's list, the timeline's "Showing ..." line, the swipe's value text).
import { useEffect, useId, useRef, useState, type ReactNode, type KeyboardEvent, type PointerEvent } from 'react';
import type { Lang } from '../../core/types';
import type { Story } from '../../core/stories';
import { checkBlock, type Cam, type SidecarBlock, type StoryBlock, type SwipeBlock, type TimelineBlock, type TourBlock } from '../../core/story-blocks/model';
import { resolveSteps, basicResolve, type StepResolver } from '../../core/story-blocks/resolve';
import { sidecarCurrent, swipeFromPointer, swipeKey, timelineKey, timelineTick, tourKey } from '../../core/story-blocks/runtime';
import { snapTime, timeLabel } from '../../core/story-blocks/frames';
import { STRINGS } from './strings';
import { usePrefersReducedMotion } from './reduced-motion';

export interface MapRequest {
  camera: Cam;
  modules: string[];
  t?: string;
  /** False under reduced motion (and on the first draw): jump to the camera, no flight. */
  animate: boolean;
  /** The story step this view is (the sidecar's current panel): a host that drives its own map by step reads it. */
  step?: number;
  /** The swipe side this map is (the host draws both under one camera). */
  side?: 'left' | 'right';
  /** The timeline's filter on the layer's temporal field. */
  filter?: { layer: string; field: string; value: number; mode: 'cumulative' | 'instant' };
}
export interface BlockProps<B extends StoryBlock> {
  block: B; story: Story; lang: Lang;
  renderMap: (m: MapRequest) => ReactNode;
  /** The resolver of the step state (Story = Play); defaults to the one Play's functions give. */
  resolve?: StepResolver;
  /** Forced in tests; otherwise read from the media query. */
  reducedMotion?: boolean;
}

const C = { text: '#14171a', muted: '#3d4650', border: '#5b6770', focus: '#0b5cad', panel: '#ffffff', chosen: '#e8f0fa' } as const;
const BTN = { minHeight: 44, minWidth: 44, padding: '0 12px', background: C.panel, color: C.text, border: `1px solid ${C.border}`, borderRadius: 6, font: 'inherit', cursor: 'pointer' } as const;
const CSS = `.od-block :focus-visible{outline:3px solid ${C.focus};outline-offset:2px}`;

function NotReady({ block, story, lang }: { block: StoryBlock; story: Story; lang: Lang }) {
  const errs = checkBlock(block, story);
  if (!errs.length) return null;
  return <div role="note" className="od-block"><p>{STRINGS[lang].notReady}</p><ul>{errs.map((e) => <li key={e}>{e}</li>)}</ul></div>;
}

// ---- swipe ----------------------------------------------------------------------------------------------------------

export function SwipeView({ block, story, lang, renderMap, resolve = basicResolve, reducedMotion }: BlockProps<SwipeBlock>) {
  const t = STRINGS[lang], rm = usePrefersReducedMotion(reducedMotion);
  const [v, setV] = useState(block.start);
  const box = useRef<HTMLDivElement>(null), dragging = useRef(false);
  const help = useId();
  if (checkBlock(block, story).length) return <NotReady block={block} story={story} lang={lang} />;
  const [st] = resolveSteps(story, [block.step], lang, resolve, rm);
  const L = block.left.label[lang], R = block.right.label[lang];
  const at = (e: PointerEvent) => { const r = box.current?.getBoundingClientRect(); if (r) setV(swipeFromPointer(e.clientX, r.left, r.width)); };
  const onKey = (e: KeyboardEvent) => { const n = swipeKey(v, e.key, e.shiftKey); if (n !== null) { e.preventDefault(); setV(n); } };
  const side = (s: 'left' | 'right') => renderMap({ camera: st.camera, modules: block[s].modules, ...(block[s].t ?? st.map.t ? { t: block[s].t ?? st.map.t } : {}), animate: false, side: s });
  return (
    <figure className="od-block" style={{ margin: 0 }}>
      <style>{CSS}</style>
      <figcaption>{st.texts.title}</figcaption>
      <div ref={box} style={{ position: 'relative', minHeight: 320, overflow: 'hidden', touchAction: 'none' }}
        onPointerMove={(e) => { if (dragging.current) at(e); }} onPointerUp={() => { dragging.current = false; }} onPointerLeave={() => { dragging.current = false; }}>
        <div style={{ position: 'absolute', inset: 0 }} aria-hidden="true">{side('left')}</div>
        <div style={{ position: 'absolute', inset: 0, clipPath: `inset(0 0 0 ${v}%)` }} aria-hidden="true">{side('right')}</div>
        <div role="slider" tabIndex={0} aria-label={t.divider} aria-describedby={help} aria-orientation="horizontal"
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={v} aria-valuetext={t.dividerValue(L, R, v)}
          onKeyDown={onKey} onPointerDown={(e) => { dragging.current = true; at(e); }}
          style={{ position: 'absolute', top: 0, bottom: 0, left: `calc(${v}% - 22px)`, width: 44, cursor: 'ew-resize', display: 'flex', justifyContent: 'center' }}>
          <span style={{ width: 3, background: C.text, boxShadow: '0 0 0 1px #fff' }} />
        </div>
        <span style={{ position: 'absolute', top: 8, left: 8, background: C.panel, color: C.text, padding: '2px 6px' }}>{L}</span>
        <span style={{ position: 'absolute', top: 8, right: 8, background: C.panel, color: C.text, padding: '2px 6px' }}>{R}</span>
      </div>
      <p id={help} style={{ color: C.muted, margin: '4px 0' }}>{t.swipeHelp} <output aria-live="polite">{v}%</output></p>
    </figure>
  );
}

// ---- sidecar --------------------------------------------------------------------------------------------------------

export function SidecarView({ block, story, lang, renderMap, resolve = basicResolve, reducedMotion }: BlockProps<SidecarBlock>) {
  const t = STRINGS[lang], rm = usePrefersReducedMotion(reducedMotion);
  const steps = resolveSteps(story, block.steps ?? story.steps.map((_, k) => k), lang, resolve, rm);
  const [cur, setCur] = useState(0);
  const panels = useRef<(HTMLElement | null)[]>([]);
  const ratios = useRef<number[]>([]);
  const curRef = useRef(0);
  // the first panel is drawn in place; a flight only after the reader has scrolled to another panel
  const [moved, setMoved] = useState(false);
  useEffect(() => {
    // The panels scroll as the page scrolls (no scroll-jacking); the observer only reports which one is in view.
    if (typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) { const k = panels.current.indexOf(e.target as HTMLElement); if (k >= 0) ratios.current[k] = e.isIntersecting ? e.intersectionRatio : 0; }
      const n = sidecarCurrent(ratios.current, curRef.current);
      if (n !== curRef.current) { curRef.current = n; setCur(n); setMoved(true); }
    }, { threshold: [0, 0.25, 0.5, 0.75, 1] });
    panels.current.forEach((p) => p && io.observe(p));
    return () => io.disconnect();
  }, [steps.length]);
  if (checkBlock(block, story).length || !steps.length) return <NotReady block={block} story={story} lang={lang} />;
  const st = steps[Math.min(cur, steps.length - 1)];
  const map = (
    <div style={{ position: 'sticky', top: 0, height: '100vh', minHeight: 320 }} role="region" aria-label={t.sidecarMap}>
      {renderMap({ camera: st.camera, modules: st.map.modules, ...(st.map.t ? { t: st.map.t } : {}), animate: !rm && moved, step: st.index })}
    </div>
  );
  const text = (
    <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
      {steps.map((s, k) => (
        <li key={s.index} ref={(el) => { panels.current[k] = el; }} aria-current={k === cur ? 'step' : undefined}
          style={{ minHeight: '80vh', padding: '24px 16px', borderLeft: `4px solid ${k === cur ? C.focus : 'transparent'}` }}>
          <h3 style={{ margin: '0 0 8px' }}><span className="sr-only" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>{t.panelOf(k + 1, steps.length)}: </span>{s.texts.title}</h3>
          <p style={{ margin: 0 }}>{s.texts.body}</p>
        </li>
      ))}
    </ol>
  );
  return (
    <section className="od-block" style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 1fr) 2fr', gap: 16 }}>
      <style>{CSS}</style>
      {block.side === 'left' ? <>{map}{text}</> : <>{text}{map}</>}
    </section>
  );
}

// ---- timeline -------------------------------------------------------------------------------------------------------

export function TimelineView({ block, story, lang, renderMap, resolve = basicResolve, reducedMotion }: BlockProps<TimelineBlock>) {
  const t = STRINGS[lang], rm = usePrefersReducedMotion(reducedMotion);
  const [v, setV] = useState(block.range[0]);
  const [playing, setPlaying] = useState(false);
  const id = useId();
  useEffect(() => {
    if (!playing) return;
    const from = v, t0 = performance.now();
    let raf = 0;
    const tick = () => {
      const r = timelineTick(block, from, (performance.now() - t0) / 1000);
      setV(r.value);
      if (r.done) setPlaying(false); else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);
  if (checkBlock(block, story).length) return <NotReady block={block} story={story} lang={lang} />;
  const [st] = resolveSteps(story, [block.step], lang, resolve, rm);
  const label = timeLabel(block.unit, v);
  const onKey = (e: KeyboardEvent) => { const n = timelineKey(block, v, e.key); if (n !== null) { e.preventDefault(); setPlaying(false); setV(n); } };
  return (
    <figure className="od-block" style={{ margin: 0 }}>
      <style>{CSS}</style>
      <figcaption>{st.texts.title}</figcaption>
      <div style={{ minHeight: 320 }} aria-hidden="true">
        {renderMap({ camera: st.camera, modules: st.map.modules, ...(st.map.t ? { t: st.map.t } : {}), animate: false, filter: { layer: block.layer, field: block.field, value: v, mode: block.mode } })}
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="button" style={BTN} aria-pressed={playing} onClick={() => { if (!playing && v >= block.range[1]) setV(block.range[0]); setPlaying(!playing); }}>
          {playing ? t.pause : t.play}
        </button>
        <label htmlFor={id}>{t.timeValue}</label>
        <input id={id} type="range" min={block.range[0]} max={block.range[1]} step={block.every} value={v} aria-valuetext={label}
          onKeyDown={onKey} onChange={(e) => { setPlaying(false); setV(snapTime(block, Number(e.target.value))); }} style={{ flex: 1, minHeight: 44, minWidth: 160 }} />
        <output htmlFor={id} aria-live={playing ? 'off' : 'polite'} style={{ fontVariantNumeric: 'tabular-nums' }}>{label}</output>
      </div>
      <p style={{ color: C.muted, margin: '4px 0' }}>{t.showing(label, block.mode)}</p>
    </figure>
  );
}

// ---- guided tour ----------------------------------------------------------------------------------------------------

export function TourView({ block, story, lang, renderMap, reducedMotion }: BlockProps<TourBlock>) {
  const t = STRINGS[lang], rm = usePrefersReducedMotion(reducedMotion);
  const [k, setK] = useState(0);
  const [moved, setMoved] = useState(false);
  const status = useId();
  if (checkBlock(block, story).length) return <NotReady block={block} story={story} lang={lang} />;
  const n = block.stops.length, stop = block.stops[k];
  const go = (j: number) => { setMoved(true); setK(Math.max(0, Math.min(n - 1, j))); };
  const onKey = (e: KeyboardEvent) => { const j = tourKey(k, n, e.key); if (j !== null && (e.target as HTMLElement).dataset.stop !== undefined) { e.preventDefault(); go(j); (e.currentTarget.querySelector(`[data-stop="${j}"]`) as HTMLElement | null)?.focus(); } };
  return (
    <section className="od-block" style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 1fr) 2fr', gap: 16 }}>
      <style>{CSS}</style>
      <nav aria-label={t.tourList} onKeyDown={onKey}>
        <ol style={{ margin: 0, paddingLeft: 24 }}>
          {block.stops.map((s, j) => (
            <li key={j}>
              <button type="button" data-stop={j} aria-current={j === k ? 'step' : undefined} onClick={() => go(j)} tabIndex={j === k ? 0 : -1}
                style={{ ...BTN, width: '100%', textAlign: 'left', background: j === k ? C.chosen : C.panel, fontWeight: j === k ? 700 : 400 }}>
                {s.title[lang]}
              </button>
            </li>
          ))}
        </ol>
      </nav>
      <div>
        <div style={{ minHeight: 320 }} aria-hidden="true">{renderMap({ camera: stop.cam, modules: [...(story.modules ?? [])], animate: moved && !rm })}</div>
        <p id={status} aria-live="polite" style={{ fontWeight: 600 }}>{t.stopOf(k + 1, n, stop.title[lang])}</p>
        {stop.text && <p>{stop.text[lang]}</p>}
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" style={BTN} onClick={() => go(k - 1)} disabled={k === 0}>{t.prev}</button>
          <button type="button" style={BTN} onClick={() => go(k + 1)} disabled={k === n - 1}>{t.next}</button>
        </div>
      </div>
    </section>
  );
}

/** Any block, by its type. */
export function BlockView(p: BlockProps<StoryBlock>) {
  switch (p.block.type) {
    case 'swipe': return <SwipeView {...(p as BlockProps<SwipeBlock>)} />;
    case 'sidecar': return <SidecarView {...(p as BlockProps<SidecarBlock>)} />;
    case 'timeline': return <TimelineView {...(p as BlockProps<TimelineBlock>)} />;
    case 'tour': return <TourView {...(p as BlockProps<TourBlock>)} />;
  }
}
