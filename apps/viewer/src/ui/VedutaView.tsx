// An old view beside the city of today: the engraving next to the map, or over it with its opacity on a slider and a
// fade from then to now, while the map's camera stands at the engraving's angle (the story step's `cam`). The
// landmarks found in both carry the same numbers on the image and on the map (story-fx.ts: vedutaCallouts); the list
// of them is the accessible way through. Loaded only on such a step.
import { useEffect, useRef, useState } from 'react';
import type { Lang, Veduta } from '../core/types';

import { catalogPair } from '../i18n';
interface Props { veduta: Veduta; imageUrl: string; lang: Lang; reducedMotion: boolean }

const T = catalogPair('vedutaView');

const CSS = `
.veduta { position: absolute; inset: 0; pointer-events: none; z-index: 2; }
.veduta .veduta-stage { position: absolute; top: 0; bottom: 0; left: 0; display: flex; align-items: center; justify-content: center; }
.veduta.side .veduta-stage { width: 50%; background: var(--surface-base); border-right: 1px solid var(--border-default); }
.veduta.over .veduta-stage { width: 100%; }
.veduta .veduta-frame { position: relative; max-width: 100%; max-height: 100%; }
.veduta .veduta-frame img { display: block; max-width: 100%; max-height: 100%; width: auto; height: auto; }
.veduta.over .veduta-frame img { width: 100%; }
.veduta .veduta-pin { position: absolute; transform: translate(-50%, -50%); min-width: 22px; height: 22px; border-radius: 11px;
  background: var(--accent-graphic); color: var(--surface-base); font: 600 12px/22px var(--font-mono); text-align: center; box-shadow: 0 0 0 2px var(--surface-base); }
.veduta .veduta-pin.on { outline: 3px solid var(--focus); outline-offset: 2px; }
.veduta .veduta-pin.unsure { background: var(--text-secondary); }
.veduta .veduta-controls { pointer-events: auto; position: absolute; left: 12px; bottom: 12px; max-width: min(360px, 46%); padding: 10px 12px;
  background: var(--surface-panel); border: 1px solid var(--border-default); border-radius: 6px; font-size: var(--font-sm); display: grid; gap: 8px; }
.veduta .veduta-controls fieldset { border: 0; padding: 0; margin: 0; display: flex; gap: 10px; flex-wrap: wrap; }
.veduta .veduta-controls ol { margin: 0; padding-left: 20px; }
.veduta .veduta-controls button.landmark { background: none; border: 0; padding: 0; color: inherit; text-decoration: underline; cursor: pointer; font: inherit; text-align: left; }
.veduta .veduta-credit { color: var(--text-secondary); }
`;

export function VedutaView({ veduta, imageUrl, lang, reducedMotion }: Props) {
  const t = T[lang];
  const [mode, setMode] = useState<'side' | 'over'>('side');
  const [opacity, setOpacity] = useState(1);
  const [shown, setShown] = useState(true);
  const [focus, setFocus] = useState<string | null>(null);
  const raf = useRef(0);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  // The fade from then to now: the engraving over the map dissolves into the city in four seconds (at once under
  // reduced motion).
  const fade = () => {
    setMode('over');
    cancelAnimationFrame(raf.current);
    if (reducedMotion) { setOpacity(0); return; }
    const t0 = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / 4000);
      setOpacity(1 - k * k * (3 - 2 * k));
      if (k < 1) raf.current = requestAnimationFrame(tick);
    };
    setOpacity(1);
    raf.current = requestAnimationFrame(tick);
  };
  const credit = `${veduta.title[lang]}, ${veduta.year}. ${veduta.author ? `${veduta.author}. ` : ''}${veduta.credit}.`;
  return (
    <div className={`veduta ${mode}`}>
      <style>{CSS}</style>
      {shown && (
        <div className="veduta-stage" style={{ opacity: mode === 'over' ? opacity : 1 }}>
          <div className="veduta-frame">
            <img src={imageUrl} alt={credit} />
            {veduta.landmarks.map((l, i) => (
              <span key={l.id} className={`veduta-pin${focus === l.id ? ' on' : ''}${l.sure ? '' : ' unsure'}`} style={{ left: `${l.img[0] * 100}%`, top: `${l.img[1] * 100}%` }} aria-hidden="true">{i + 1}</span>
            ))}
          </div>
        </div>
      )}
      <div className="veduta-controls" role="group" aria-label={veduta.title[lang]}>
        <button type="button" className="chip" aria-pressed={shown} onClick={() => setShown((v) => !v)}>{shown ? t.hide : t.show}</button>
        {shown && <>
          <fieldset>
            <legend className="eyebrow">{t.mode}</legend>
            {(['side', 'over'] as const).map((m) => (
              <label key={m}><input type="radio" name="veduta-mode" checked={mode === m} onChange={() => { cancelAnimationFrame(raf.current); setMode(m); setOpacity(1); }} /> {t[m]}</label>
            ))}
          </fieldset>
          {mode === 'over' && (
            <label>{t.opacity} <input type="range" min={0} max={1} step={0.05} value={opacity} onChange={(e) => { cancelAnimationFrame(raf.current); setOpacity(Number(e.target.value)); }} /></label>
          )}
          <button type="button" className="chip" onClick={fade}>{t.fade}</button>
        </>}
        <div>
          <span className="eyebrow">{t.landmarks}</span>
          <ol>
            {veduta.landmarks.map((l) => (
              <li key={l.id}><button type="button" className="landmark" aria-pressed={focus === l.id} onClick={() => setFocus((f) => (f === l.id ? null : l.id))}>{l.name[lang]}</button></li>
            ))}
          </ol>
        </div>
        {veduta.camNote && <p className="small" style={{ margin: 0 }}>{veduta.camNote[lang]}</p>}
        <p className="small veduta-credit" style={{ margin: 0 }}>{t.credit}: {credit}</p>
      </div>
    </div>
  );
}
