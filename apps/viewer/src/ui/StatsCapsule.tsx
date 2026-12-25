// The renderer capsule (N3): what really draws the page and how fast, for the "how it is made" clips and for honesty
// about the fallback. The map is MapLibre on WebGL2 (or WebGL 1 on old devices); the own 3D views (splats, sky, space)
// use WebGPU where the browser has it, else WebGL2. Frames per second over the last second; the JS heap where the
// browser tells it (Chromium). The data loaded so far (the place's files and tiles, MB over the network as the browser
// reports them; cached ones count 0) and the objects the active layers have in view. Shown with `?stats=1` or the
// theme's fx.stats.enabled.
import './StatsCapsule.styles.css';
import { useEffect, useState } from 'react';
import type { Lang } from '../core/types';

import { catalogPair } from '../i18n';
const T = catalogPair('statsCapsule');

/** MB of the place's data and tiles fetched so far (the resources under data/ or ending .pmtiles / .json / .pbf). */
function dataMb(): number {
  const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
  const bytes = entries.filter((e) => /\/data\/|\.pmtiles|\.pbf|\.geojson|manifest\.json/.test(e.name)).reduce((a, e) => a + (e.transferSize || e.encodedBodySize || 0), 0);
  return bytes / 1048576;
}

/** The map canvas's context: asking a canvas for the kind it already has returns it; another kind returns null. */
function mapRenderer(): string {
  const c = document.querySelector<HTMLCanvasElement>('.maplibregl-canvas');
  if (!c) return '-';
  return c.getContext('webgl2') ? 'WebGL2' : 'WebGL';
}

export function StatsCapsule({ lang, objects }: { lang: Lang; objects?: number }) {
  const t = T[lang];
  const [fps, setFps] = useState(0);
  const [mb, setMb] = useState<number | null>(null);
  const [data, setData] = useState(0);
  const [gl] = useState(mapRenderer);
  const views = typeof navigator !== 'undefined' && 'gpu' in navigator ? 'WebGPU' : `WebGL2 (${t.fallback})`;
  useEffect(() => {
    let raf = 0, frames = 0, from = performance.now();
    const tick = (now: number) => {
      frames++;
      if (now - from >= 1000) {
        setFps(Math.round((frames * 1000) / (now - from)));
        const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
        setMb(mem ? Math.round(mem.usedJSHeapSize / 1048576) : null);
        setData(dataMb());
        frames = 0; from = now;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <p className="stats-capsule mono" role="status" aria-live="off" aria-label={t.label}>
      <span>{t.map} {gl}</span><span>{t.views} {views}</span><span>{fps} {t.fps}</span>{mb !== null && <span>{mb} MB</span>}<span>{t.data} {data.toFixed(1)} MB</span>{objects !== undefined && <span>{objects.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-GB')} {t.objects}</span>}
    </p>
  );
}
