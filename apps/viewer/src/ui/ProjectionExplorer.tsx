// Keyboard: the lists and the slider are native controls; the arriving map's class and note are read out (aria-live).
// Reduced motion: nothing plays by itself, the slider moves the change.
import { useEffect, useRef, useState } from 'react';
import { catalogOf } from '../core/projection-catalog';
import type { Projection } from '@orizont3d/core/projection-morph';
import { preloadRelief, reliefPicture } from './clip-overlay/relief-gl';
import { drawExplorer, drawLocal, EXPLORER_IDS, KEEPS_LABEL, LOCAL_IDS, LOCAL_NAME, localData, localRows, preloadLocal, type LocalCrs, type LocalData, type ProjectionExplorerFx } from './clip-overlay/projection-explorer-draw';

type Lang = 'en' | 'ro';
/** The city table's rows (the figures themselves come from the data file's stats, computed with PROJ). */
const ROWS = {
  scale: { en: 'Scale N-S / E-W', ro: 'Scară N-S / E-V' }, area: { en: 'Area', ro: 'Arie' },
  conv: { en: 'Grid north vs true north', ro: 'Nordul grilei față de cel geografic' }, dev: { en: 'Left to Stereo 70 after turn and scale', ro: 'Rămas față de Stereo 70 după rotire și scară' },
};
const T = {
  en: { title: 'Projection explorer', from: 'From', to: 'To', blend: 'From one map to the other', play: 'Play', pause: 'Pause', keeps: 'keeps', view: 'View', world: 'World', city: 'City', tableCaption: 'At the city center, computed with PROJ', measure: 'Measure' },
  ro: { title: 'Explorator de proiecții', from: 'De la', to: 'La', blend: 'De la o hartă la cealaltă', play: 'Pornește', pause: 'Oprește', keeps: 'păstrează', view: 'Vedere', world: 'Lume', city: 'Oraș', tableCaption: 'În centrul orașului, calculat cu PROJ', measure: 'Măsura' },
};

export function ProjectionExplorer({ fx, lang, ui, ink, localInitial }: { fx: ProjectionExplorerFx; lang: Lang; ui: string; ink: string; /** tests: the city data at once */ localInitial?: LocalData }) {
  const first = fx.pairs?.[0] ?? (['mercator', 'equalEarth'] as [Projection, Projection]);
  const [mode, setMode] = useState<'world' | 'city'>(fx.mode ?? 'world');
  const src = fx.local ?? 'data/cluj-napoca/local-projections.json';
  const [local, setLocal] = useState<LocalData | null>(localInitial ?? localData(src));
  const [la, setLa] = useState<LocalCrs>(((fx.localPair ?? ['3857', '3844'])[0]) as LocalCrs);
  const [lb, setLb] = useState<LocalCrs>(((fx.localPair ?? ['3857', '3844'])[1]) as LocalCrs);
  useEffect(() => { if (mode === 'city' && !local) preloadLocal(src).then(() => setLocal(localData(src))); }, [mode, local, src]);
  // The world's shaded relief under the lines (the look's `relief`), drawn once it is decoded
  const reliefSrc = fx.look?.relief?.src;
  const [reliefThere, setReliefThere] = useState(!!reliefPicture(reliefSrc));
  useEffect(() => { if (reliefSrc && !reliefPicture(reliefSrc)) void preloadRelief(reliefSrc).then(() => setReliefThere(!!reliefPicture(reliefSrc))); }, [reliefSrc]);
  const [a, setA] = useState<Projection>(first[0]);
  const [b, setB] = useState<Projection>(first[1]);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tx = T[lang];

  useEffect(() => {
    const c = canvas.current; if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = c.clientWidth || 560, h = c.clientHeight || 360;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    const g = c.getContext('2d'); if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (mode === 'city') { g.clearRect(0, 0, w, h); if (local) drawLocal(g, { x: 0, y: 0, w, h }, local, la, lb, t, lang, { ui }, 1, ROWS); }
    else drawExplorer(g, { x: 0, y: 0, w, h }, a, b, t, lang, { text: ink, secondary: ink, accent: ink, ui }, fx.look ?? {}, 1, true);
  }, [a, b, t, lang, ui, ink, fx.look, mode, local, la, lb, reliefThere]);

  useEffect(() => {
    if (!playing || reduced) return;
    let raf = 0; const start = performance.now(), from = t;
    const tick = (now: number) => { const v = Math.min(1, from + (now - start) / 2500); setT(v); if (v < 1) raf = requestAnimationFrame(tick); else setPlaying(false); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, reduced]);

  const eb = catalogOf(t < 0.5 ? a : b);
  const option = (id: Projection) => <option key={id} value={id}>{catalogOf(id)?.name[lang] ?? id}</option>;
  return (
    <section className="projection-explorer" aria-label={tx.title}>
      <h3>{tx.title}</h3>
      <div className="projection-explorer-controls">
        <div role="group" aria-label={tx.view}>
          <button type="button" aria-pressed={mode === 'world'} onClick={() => { setMode('world'); setT(0); }}>{tx.world}</button>
          <button type="button" aria-pressed={mode === 'city'} onClick={() => { setMode('city'); setT(0); }}>{tx.city}</button>
        </div>
        {mode === 'city' ? (<>
          <label>{tx.from} <select value={la} onChange={(e) => { setLa(e.target.value as LocalCrs); setT(0); }}>{LOCAL_IDS.map((id) => <option key={id} value={id}>{LOCAL_NAME[id][lang]}</option>)}</select></label>
          <label>{tx.to} <select value={lb} onChange={(e) => { setLb(e.target.value as LocalCrs); setT(0); }}>{LOCAL_IDS.map((id) => <option key={id} value={id}>{LOCAL_NAME[id][lang]}</option>)}</select></label>
        </>) : (<>
        <label>{tx.from} <select value={a} onChange={(e) => { setA(e.target.value as Projection); setT(0); }}>{EXPLORER_IDS.map(option)}</select></label>
        <label>{tx.to} <select value={b} onChange={(e) => { setB(e.target.value as Projection); setT(0); }}>{EXPLORER_IDS.map(option)}</select></label>
        </>)}
        <label>{tx.blend} <input type="range" min={0} max={1} step={0.01} value={t} aria-valuetext={`${Math.round(t * 100)} % ${mode === 'city' ? LOCAL_NAME[lb][lang] : (catalogOf(b)?.name[lang] ?? b)}`} onChange={(e) => { setPlaying(false); setT(Number(e.target.value)); }} /></label>
        {!reduced && <button type="button" onClick={() => { if (t >= 1) setT(0); setPlaying((p) => !p); }}>{playing ? tx.pause : tx.play}</button>}
      </div>
      <canvas ref={canvas} style={{ width: '100%', aspectRatio: '16 / 10', display: 'block' }} role="img"
        aria-label={mode === 'city' ? `${LOCAL_NAME[la][lang]} → ${LOCAL_NAME[lb][lang]}` : `${catalogOf(a)?.name[lang] ?? a} → ${catalogOf(b)?.name[lang] ?? b}`} />
      {mode === 'city' && local && (
        <table className="projection-explorer-table">
          <caption>{tx.tableCaption}</caption>
          <thead><tr><th scope="col">{tx.measure}</th><th scope="col">{LOCAL_NAME[la][lang]}</th><th scope="col">{LOCAL_NAME[lb][lang]}</th></tr></thead>
          <tbody>{localRows(local.stats, la, lb, lang, ROWS).map(([label, va, vb]) => <tr key={label}><th scope="row">{label}</th><td>{va}</td><td>{vb}</td></tr>)}</tbody>
        </table>
      )}
      {mode === 'city' ? <p aria-live="polite">{LOCAL_NAME[t < 0.5 ? la : lb][lang]}</p> : eb && <p aria-live="polite"><strong>{eb.name[lang]}</strong>: {KEEPS_LABEL[eb.keeps][lang]}. {eb.keepsNote[lang]}</p>}
    </section>
  );
}
