// Time: compact by default (18:42 / SUNSET +12 MIN), the slider only on request; in Play the story owns it.
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Clock, Pause, Play, Sun } from 'lucide-react';
import { activeStop, current, lightStops, sunLabel, sunPlace, sunTicks } from '../core/sun';
import { lightNote } from '../core/light-note';
import type { Camera, Lang, Place } from '../core/types';
import { Telemetry } from './Telemetry';
import { YearScrubber } from './YearScrubber';

const SavedViews = lazy(() => import('./SavedViews').then((m) => ({ default: m.SavedViews })));
import { dayOfYear, daysIn, seasonTicks, withDay } from '../core/season';

interface Props { place: Place; t?: string; lang: Lang; playing: boolean; running: boolean; /** The camera, for the instruments. */ cam?: Camera; projection?: 'globe' | 'mercator'; /** Epoch stops of the inspected layer, the epoch shown, and the handlers. */ epochs?: { values: number[]; label: Record<Lang, string> }; epoch?: number; epochRunning?: boolean; onEpoch?: (e: number | undefined) => void; onRunEpochs?: () => void; /** The year slider with its decades, when the layer's epochs are building years. */ yearScrub?: { d: import('../core/year-scrub').Decades; year: number | null; eras?: number[]; onYear: (y: number | null) => void; /** What the slider is drawn inside (the story's events, not in the public build); absent = the slider alone. */ wrap?: (slider: import('react').ReactNode) => import('react').ReactNode }; onChange: (t: string | undefined) => void; onRunDay: () => void; /** Element 7 / finish F5: the terrain's effective vertical exaggeration (the module's times the tune's), a slider, x1 / x2 / x6 and the sentence that states it, when the place has 3D terrain. */ exaggeration?: number; onExaggeration?: (v: number) => void; /** In a dialog (the diorama): the map's panels do not follow its height. */ floating?: boolean; /** F15: how the theme lights the map, for the sentence that says it. */ lightOpts?: { overcast?: boolean; multiRelief?: boolean }; /** Fly to a saved view (the camera widget's list). */ onView?: (cam: Camera) => void }

const T = {
  ro: { reliefSaid: (x: string) => `Relief exagerat x ${x}: un deal de 100 m apare de ${x} ori mai înalt; rigla din scenă are 500 m reali, pe trepte de 100 m.`, eyebrow: 'Oră', story: 'Ora controlată de poveste', now: 'acum', set: 'Alege ora', sunrise: 'răsărit', noon: 'amiază', sunset: 'apus', runDay: 'Redă ziua', stopDay: 'Oprește', camera: 'Cameră', allEpochs: 'tot', all: 'tot', until: 'până în', runEpochs: 'Redă creșterea', sunsetIn: 'apus în', sunsetAgo: 'apus', sunriseIn: 'răsărit în', sunriseAgo: 'răsărit', h: 'h', min: 'min', reset: 'Acum', day: 'Ziua din an', spring: 'echinocțiu', summer: 'solstițiu', autumn: 'echinocțiu', winter: 'solstițiu', months: 'IFMAMIIASOND', light: 'Lumină', season: 'Anotimp', seasons: { spring: 'Echinocțiu mar.', summer: 'Solstițiu iun.', autumn: 'Echinocțiu sep.', winter: 'Solstițiu dec.' }, lights: { sunrise: 'Răsărit', morning: 'Dimineață', noon: 'Amiază', golden: 'Ora de aur', sunset: 'Apus', night: 'Noapte' }, relief: 'Relief' },
  en: { reliefSaid: (x: string) => `Relief exaggerated x ${x}: a 100 m hill looks ${x} times as tall; the ruler in the scene is 500 real meters in steps of 100 m.`, eyebrow: 'Time', story: 'Time controlled by story', now: 'now', set: 'Set the time', sunrise: 'sunrise', noon: 'noon', sunset: 'sunset', runDay: 'Play the day', stopDay: 'Stop', camera: 'Camera', allEpochs: 'all', all: 'all', until: 'by', runEpochs: 'Play the growth', sunsetIn: 'sunset in', sunsetAgo: 'sunset', sunriseIn: 'sunrise in', sunriseAgo: 'sunrise', h: 'h', min: 'min', reset: 'Now', day: 'Day of the year', spring: 'equinox', summer: 'solstice', autumn: 'equinox', winter: 'solstice', months: 'JFMAMJJASOND', light: 'Light', season: 'Season', seasons: { spring: 'March equinox', summer: 'June solstice', autumn: 'September equinox', winter: 'December solstice' }, lights: { sunrise: 'Sunrise', morning: 'Morning', noon: 'Noon', golden: 'Golden hour', sunset: 'Sunset', night: 'Night' }, relief: 'Relief' },
};

export function TimeControl({ place, t, lang, playing, running, cam, projection, epochs, epoch, epochRunning, onEpoch, onRunEpochs, yearScrub, onChange, onRunDay, exaggeration, onExaggeration, floating, lightOpts, onView }: Props) {
  const tr = T[lang];
  const [open, setOpen] = useState(false);
  // The panels above follow this panel's height (it grows with the slider, the epochs and the instruments).
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = panel.current;
    if (!el || floating) return;
    const apply = () => document.documentElement.style.setProperty('--time-h', `${el.offsetHeight}px`);
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => ro.disconnect();
  }, [floating]);
  const { date, hours, minutes } = current(place, t);
  const value = hours + minutes / 60;
  const ticks = sunTicks(place, t);
  const stops = lightStops(place, t);
  const active = activeStop(stops, value);
  const year = Number(date.slice(0, 4));
  const hhmm = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  const sp = open ? sunPlace(place, t) : null;
  const note = sp ? lightNote(sp.altitude, sp.azimuth, lang, lightOpts) : { sun: '', light: '' };
  const set = (v: number) => {
    const h = Math.floor(v); const m = Math.round((v - h) * 60);
    onChange(`${date}T${String(Math.min(23, h)).padStart(2, '0')}:${String(m === 60 ? 59 : m).padStart(2, '0')}`);
  };
  return (
    <div ref={panel} className="panel time-control" onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
      <div className="row">
        <div>
          <span className="eyebrow">{tr.eyebrow}</span>
          <strong className="mono">{`${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`}</strong>
          <small className="mono">{playing ? tr.story : sunLabel(place, t, lang)}{!playing && !t ? ` · ${tr.now}` : ''}</small>
        </div>
        <button type="button" className="icon-button" aria-label={tr.set} aria-expanded={open} disabled={playing} onClick={() => setOpen(!open)}>
          <Clock size={14} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>
      {epochs && onEpoch && (
        <div className="epochs">
          <div className="row">
            <span className="eyebrow">{epochs.label[lang]}</span>
            <strong className="mono">{epoch === undefined ? tr.allEpochs : (epoch === epochs.values[0] ? `${tr.until} ${epoch}` : String(epoch))}</strong>
          </div>
          {yearScrub ? (yearScrub.wrap ?? ((n) => n))(<YearScrubber d={yearScrub.d} year={yearScrub.year} eras={yearScrub.eras} lang={lang} onYear={yearScrub.onYear} />) : (
            <>
              <input type="range" min={0} max={epochs.values.length} step={1} value={epoch === undefined ? epochs.values.length : Math.max(0, epochs.values.indexOf(epoch))} aria-label={epochs.label[lang]} aria-valuetext={epoch === undefined ? tr.allEpochs : String(epoch)}
                onChange={(e) => { const i = Number(e.target.value); onEpoch(i >= epochs.values.length ? undefined : epochs.values[i]); }} />
              <div className="time-scale mono"><span>{epochs.values[0]}</span><span>{epochs.values[epochs.values.length - 1]}</span><span>{tr.all}</span></div>
            </>
          )}
          {onRunEpochs && <button type="button" className="text-button" onClick={onRunEpochs} aria-pressed={!!epochRunning}>{epochRunning ? <Pause size={12} strokeWidth={1.5} aria-hidden="true" /> : <Play size={12} strokeWidth={1.5} aria-hidden="true" />} {epochRunning ? tr.stopDay : tr.runEpochs}</button>}
        </div>
      )}
      {cam && <div className="telemetry"><Telemetry cam={cam} projection={projection} lang={lang} />{onView && <Suspense fallback={null}><SavedViews place={place.id} cam={cam} lang={lang} onGo={onView} /></Suspense>}</div>}
      {open && !playing && (
        <div className="time-slider">
          {/* The light in one row: the real Sun's moments of this day, each a jump to its local time. */}
          <fieldset className="light-row">
            <legend className="eyebrow">{tr.light}</legend>
            <div className="segmented" role="group">
              {stops.map((st) => (
                <button key={st.id} type="button" aria-pressed={active === st.id} className={active === st.id ? 'is-active' : ''} title={`${tr.lights[st.id]} ${st.label}`}
                  onClick={() => set(st.hours)}>{tr.lights[st.id]}</button>
              ))}
            </div>
          </fieldset>
          {/* F15: the season's turning points, the same hour on that day; with the light row, "season + hour". */}
          <fieldset className="light-row">
            <legend className="eyebrow">{tr.season}</legend>
            <div className="segmented" role="group">
              {seasonTicks(year).map((k) => (
                <button key={k.id} type="button" aria-pressed={dayOfYear(date) === k.day} className={dayOfYear(date) === k.day ? 'is-active' : ''}
                  onClick={() => onChange(withDay(`${date}T${hhmm}`, k.day))}>{tr.seasons[k.id]}</button>
              ))}
            </div>
          </fieldset>
          <p className="small muted" style={{ margin: '4px 0' }}>{note.sun} {note.light}</p>
          <input type="range" min={0} max={23.75} step={0.25} value={value} aria-label={tr.set} aria-valuetext={`${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`} onChange={(e) => set(Number(e.target.value))} />
          <div className="time-ticks mono" aria-hidden="true">
            {ticks.map((k) => (
              <span key={k.id} className={`tick tick-${k.id}`} style={{ left: `${(100 * k.hours) / 24}%` }}>
                <i />{tr[k.id]} {k.label}
              </span>
            ))}
          </div>
          <div className="time-scale mono"><span>00</span><span>12</span><span>24</span></div>
          {/* The date through the year: the same hour on another day; the seasons' turning points marked. */}
          <input type="range" min={1} max={daysIn(year)} step={1} value={dayOfYear(date)} aria-label={tr.day}
            aria-valuetext={new Date(`${date}T12:00:00Z`).toLocaleDateString(lang === 'ro' ? 'ro-RO' : 'en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })}
            onChange={(e) => onChange(withDay(`${date}T${hhmm}`, Number(e.target.value)))} />
          <div className="time-ticks mono" aria-hidden="true">
            {seasonTicks(year).map((k) => <span key={k.id} className="tick" style={{ left: `${(100 * (k.day - 1)) / daysIn(year)}%` }}><i />{tr[k.id]}</span>)}
          </div>
          <div className="time-scale mono" aria-hidden="true">{tr.months.split('').map((m, i) => <span key={i}>{m}</span>)}</div>
          {exaggeration !== undefined && onExaggeration && (
            <label className="relief-row small">
              <span className="eyebrow">{tr.relief}</span>
              <input type="range" min={0.5} max={8} step={0.1} value={exaggeration} aria-valuetext={`x ${exaggeration.toFixed(1)}`} onChange={(e) => onExaggeration(Number(e.target.value))} />
              <span className="mono">x {exaggeration.toFixed(1)}</span>
            </label>
          )}
          {exaggeration !== undefined && onExaggeration && (
            <div className="row small" role="group" aria-label={tr.relief} style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              {[1, 2, 6].map((x) => <button key={x} type="button" className="chip" aria-pressed={Math.abs(exaggeration - x) < 0.05} onClick={() => onExaggeration(x)}>x{x}</button>)}
              <span className="muted">{tr.reliefSaid(exaggeration.toFixed(1))}</span>
            </div>
          )}
          <div className="time-actions">
            <button type="button" className="text-button" onClick={onRunDay} aria-pressed={running}>
              {running ? <Pause size={12} strokeWidth={1.5} aria-hidden="true" /> : <Sun size={12} strokeWidth={1.5} aria-hidden="true" />} {running ? tr.stopDay : tr.runDay}
            </button>
            <button type="button" className="text-button" onClick={() => onChange(undefined)}>{tr.reset}</button>
          </div>
        </div>
      )}
    </div>
  );
}
