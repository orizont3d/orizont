// The bar under the sky from the ground: the hour seen, the constellations, the slow turn, the full dome and the way
// back to the map. The state stays in App (the map reads it too); the bar only changes it.
import { useEffect, useState } from 'react';
import type { GroundSky, Lang } from '../core/types';
import { starsLine } from '../core/star-credit';
import { skyLabelsFor, skyLabelsLine, type SkyFigure, type SkyLabelsLook, type StarCat } from '../core/sky-labels';

export type { GroundSky };

interface Props { sky: GroundSky; lang: Lang; timeZone: string; reducedMotion: boolean; onChange: (sky: GroundSky) => void; /** The full dome (the sky dialog); absent = no such button (the public build). */ onDome?: () => void; onLeave: () => void;
  /** The names on the sky (fx.skyLabels); with it on, a button for them and the same names as text. */
  labels?: SkyLabelsLook }

/** The catalogue and the figures the sky layer draws from, loaded once (the browser has them cached by then). */
let skyData: Promise<{ cat: StarCat | null; figures: SkyFigure[] | null }> | null = null;
const loadSkyData = () => (skyData ??= Promise.all([
  import('../three/star-catalog').then((m) => m.loadCatalogue()),
  fetch(`${import.meta.env.BASE_URL}space/constellations.json`).then((r) => (r.ok ? (r.json() as Promise<SkyFigure[]>) : null)).catch(() => null),
]).then(([cat, figures]) => ({ cat, figures })));

/** The names the sky layer writes, as one sentence (the same pure function decides both). */
function useSkyLabelsLine(sky: GroundSky, look: SkyLabelsLook | undefined, lang: Lang): string | null {
  const [line, setLine] = useState<string | null>(null);
  const on = !!look?.enabled && sky.labels !== false;
  const key = on ? `${sky.lng},${sky.lat},${sky.when.getTime()},${sky.glow},${JSON.stringify(look)},${lang}` : '';
  useEffect(() => {
    if (!on || !look) { setLine(null); return; }
    let gone = false;
    void loadSkyData().then(({ cat, figures }) => { if (!gone) setLine(cat ? skyLabelsLine(skyLabelsFor(cat, figures, sky, look), lang) : null); });
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return line;
}

export function GroundSkyBar({ sky, lang, timeZone, reducedMotion, onChange, onDome, onLeave, labels }: Props) {
  const ro = lang === 'ro';
  const named = useSkyLabelsLine(sky, labels, lang);
  return (
    <div className="panel ground-sky-bar" role="group" aria-label={ro ? 'Cerul de pe pământ' : 'The sky from the ground'}>
      <span className="eyebrow accent mono">{ro ? 'Cerul de aici' : 'The sky from here'} · {sky.when.toLocaleTimeString(ro ? 'ro-RO' : 'en-GB', { hour: '2-digit', minute: '2-digit', timeZone })}</span>
      <button type="button" className="chip" aria-pressed={sky.figures} onClick={() => onChange({ ...sky, figures: !sky.figures })}>{ro ? 'Constelații' : 'Constellations'}</button>
      {labels?.enabled && <button type="button" className="chip" aria-pressed={sky.labels !== false} onClick={() => onChange({ ...sky, labels: sky.labels === false })}>{ro ? 'Nume' : 'Names'}</button>}
      {!reducedMotion && <button type="button" className="chip" aria-pressed={sky.spin} onClick={() => onChange({ ...sky, spin: !sky.spin })}>{ro ? 'Rotire lentă' : 'Slow turn'}</button>}
      {onDome && <button type="button" className="chip" onClick={onDome}>{ro ? 'Bolta completă' : 'The full dome'}</button>}
      <button type="button" className="chip" onClick={onLeave}>{ro ? 'Înapoi la hartă' : 'Back to the map'}</button>
      <span className="small muted">{ro ? 'Trage în sus ca să privești cerul; un clic pe hartă oprește sau repornește rotirea.' : 'Drag up to look at the sky; a click on the map stops or restarts the turn.'}</span>
      {labels?.enabled && <span className="small" role="status">{named ?? ''}</span>}
      <span className="small muted">{starsLine(ro ? 'ro' : 'en')}</span>
    </div>
  );
}
