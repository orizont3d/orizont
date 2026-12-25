// The series cards over the map, inside the frame of the post format: the title card, the big number, the
// comparison with the same day in the other city, the fact card with a real series, and the source band on every
// format. Outside the frame the map is dimmed, so the crop of a 4:5 or 1:1 post shows before the capture. The sizes
// follow the frame's height, so the three formats read alike. Text only, no pointer events: the map stays usable.
import { useEffect, useMemo, useState } from 'react';
import { places } from '../core/config';
import type { Manifest } from '@orizont3d/data/manifest';
import { modules } from '../core/modules';
import { frameRect, safeInsets, type CardKind, type Format } from '../core/series-cards';
import { cardsFor } from '../core/series-cards-build';
import { stories, type Story } from '../core/stories';
import { dataUrl } from '@orizont3d/data/data';
import type { Lang } from '../core/types';
import { Chart } from './Chart';

import { catalogPair } from '../i18n';
interface Props {
  story: Story;
  cards: CardKind[];
  format?: Format;
  manifest: Manifest | null;
  /** The sky is the real one (fx.clouds.source 'real'): its source joins the credits. */
  realClouds?: boolean;
  lang: Lang;
  /** The hour on the map, for the cursor of an hourly series. */
  hour?: number;
}

const T = catalogPair('seriesFrame');

function useViewport() {
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const on = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return size;
}

export function SeriesFrame({ story, cards, format, manifest, lang, hour, realClouds }: Props) {
  const t = T[lang];
  const { w, h } = useViewport();
  const twin = useMemo(() => stories.find((s) => s.day === story.day && s.place !== story.place), [story]);
  const [twinManifest, setTwinManifest] = useState<{ id: string; data: Manifest } | null>(null);
  useEffect(() => {
    if (!twin || !cards.includes('compare')) return;
    let alive = true;
    fetch(dataUrl(`data/${twin.place}/manifest.json`)).then((r) => (r.ok ? r.json() : null))
      .then((data) => { if (alive && data) setTwinManifest({ id: twin.place, data }); }).catch(() => { /* no comparison */ });
    return () => { alive = false; };
  }, [twin, cards]);

  const c = cardsFor(story, {
    lang,
    layerOf: (id) => modules[id]?.requires[0], tierOf: (pid, key) => { const pl = places[pid]; const c = pl?.sources[key]?.credit; return c ? pl.credits[c]?.tier : undefined; },
    moduleTitle: (id) => modules[id]?.title,
    placeName: (id) => places[id]?.name[lang] ?? id,
    manifests: { [story.place]: manifest, ...(twinManifest ? { [twinManifest.id]: twinManifest.data } : {}) },
    stories,
    realClouds,
  });
  const f = format ?? '16x9';
  const r = format ? frameRect(w, h, format) : { x: 0, y: 0, w, h };
  const s = safeInsets(f);
  const style = {
    left: r.x, top: r.y, width: r.w, height: r.h,
    padding: `${s.top * r.h}px ${s.right * r.w}px ${s.bottom * r.h}px ${s.left * r.w}px`,
    '--u': `${r.h / 100}px`,
  } as React.CSSProperties;
  const show = (k: CardKind) => cards.includes(k);
  return (
    <div className={`series-frame fmt-${f}${format ? ' is-cropped' : ''}`} style={style} aria-label={t.frame} role="group">
      {show('title') && (
        <header className="series-card series-title">
          <span className="series-eyebrow mono">#30DayMapChallenge · {c.title.day > 0 ? `${t.day} ${c.title.day} · ` : ''}{c.title.challenge}</span>
          <h2>{c.title.title}</h2>
          <span className="series-place mono">{c.title.place}</span>
        </header>
      )}
      {show('stamp') && c.stamp && (
        <div className="series-card mono" style={{ position: 'absolute', left: `${s.left * r.w}px`, bottom: `calc(${s.bottom * r.h}px + 24 * var(--u))`, background: '#f2ede1', color: '#1f1d1a', padding: 'calc(0.8 * var(--u)) calc(1.2 * var(--u))', fontSize: 'calc(1.9 * var(--u))', fontWeight: 600, transform: 'rotate(-1.4deg)', boxShadow: '0 calc(0.3 * var(--u)) calc(1.2 * var(--u)) rgba(0,0,0,0.35)', outline: '1px solid #8a7f6a', outlineOffset: 'calc(-0.4 * var(--u))' }}>{c.stamp}</div>
      )}
      <div className="series-bottom">
        <div className="series-left">
          {show('number') && c.number && (
            <div className="series-card series-number">
              <strong className="mono">{c.number.value}</strong>
              <span>{c.number.label}</span>
            </div>
          )}
          {show('compare') && c.compare && (
            <div className="series-card series-compare">
              <span className="series-eyebrow mono">{c.compare.label}</span>
              <div className="series-pair">
                {[c.compare.a, c.compare.b].map((x) => (
                  <div key={x.place}><strong className="mono">{x.value}</strong><span>{x.place}</span>{x.source && <small className="mono">{x.source}</small>}</div>
                ))}
              </div>
            </div>
          )}
        </div>
        {show('conclusion') && c.conclusion && (
          <div className="series-card" style={{ borderLeft: 'calc(0.5 * var(--u)) solid var(--accent-primary, #43d9cd)' }}>
            <strong style={{ fontSize: 'calc(3 * var(--u))' }}>{c.conclusion.text}</strong>
            {c.conclusion.source && <small className="mono" style={{ display: 'block' }}>{c.conclusion.source}</small>}
          </div>
        )}
        {show('fact') && c.fact && (
          <div className="series-card series-fact">
            <p>{c.fact.text}</p>
            {c.fact.series && <Chart series={c.fact.series} lang={lang} hour={hour} />}
          </div>
        )}
      </div>
      {c.source && <footer className="series-source mono">{t.source}: {c.source}</footer>}
    </div>
  );
}
