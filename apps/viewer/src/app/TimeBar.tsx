import { setPath } from '../core/fx';
import { type OdModule } from '../core/module';
import { placeTime, wallClock } from '../core/time';
import { getTimes } from 'suncalc';
import type { AppState, Camera, HandoffCamera, Theme } from '../core/types';
import { decades } from '../core/year-scrub';
import { shownWidgets } from '../core/screen-widgets';
import { TimeControl } from '../ui/TimeControl';
import { Suspense, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { TimelineEvents } from '../ui/incubator-tools';
import type { FxValues } from '../core/fx';
import type { Lang, Place } from '../core/types';
import type { useClockRun, useEpochRun } from '../ui/use-clocks';
type Update = (patch: Partial<AppState>) => void;
type GoTo = (cam?: Camera, duration?: number, from?: HandoffCamera, delay?: number) => void;

interface TimeBarProps {
  state: AppState;
  update: Update;
  goTo: GoTo;
  place: Place;
  lang: Lang;
  looks: FxValues;
  /** A story's tour is open. */
  playing: boolean;
  /** The running clock and the running epochs (ui/use-clocks.ts). */
  clock: ReturnType<typeof useClockRun>;
  epochs: ReturnType<typeof useEpochRun>;
  inspected: OdModule | undefined;
  yearDecades: ReturnType<typeof decades> | null;
  widgets: ReturnType<typeof shownWidgets>;
  /** The terrain module's own exaggeration; the control speaks the effective one (times the tune's). */
  terrainBase: number | undefined;
  setTune: Dispatch<SetStateAction<Partial<Theme>>>;
  storyEvents?: unknown[];
}

/** The time control wired to the app: the clock and "play the day", the epochs and "play the growth", the year
 *  scrub of the inspected layer, the relief's exaggeration. */
export function TimeBar({ state, update, goTo, place, lang, looks, playing, clock, epochs, inspected, yearDecades, widgets, terrainBase, setTune, storyEvents }: TimeBarProps) {
  const { run, runClock, stopClock } = clock;
  const { epochRun, setEpochRun, revealYear, runEpochs, scrub } = epochs;
  // "Play the day": from an hour before sunrise to an hour after sunset, in 24 seconds.
  const runDay = () => {
    const base = state.t ? placeTime(state.t, place.timezone) : new Date();
    const times = getTimes(base, place.center[1], place.center[0]);
    const iso = (d: Date) => { const w = wallClock(d, place.timezone); return `${w.date}T${String(w.hours).padStart(2, '0')}:${String(w.minutes).padStart(2, '0')}`; };
    const rise = times.sunrise instanceof Date && !Number.isNaN(times.sunrise.getTime()) ? times.sunrise : new Date(base.setHours(6, 0));
    const set = times.sunset instanceof Date && !Number.isNaN(times.sunset.getTime()) ? times.sunset : new Date(base.setHours(18, 0));
    runClock(iso(new Date(rise.getTime() - 3600e3)), iso(new Date(set.getTime() + 3600e3)), 24);
  };
  const onYear = (y: number) => { update({ epoch: undefined }); scrub(y); };
  const wrap = storyEvents && yearDecades ? (slider: ReactNode) => <Suspense fallback={slider}><TimelineEvents raw={storyEvents} min={yearDecades.min} max={yearDecades.max} year={revealYear} lang={lang} onYear={onYear}>{slider}</TimelineEvents></Suspense> : undefined;
  return <TimeControl onView={(c) => goTo(c, 1.6)} place={place} t={state.t} lang={lang} playing={playing} running={!!run} cam={widgets.includes('camera') ? state.cam : undefined} projection={state.projection}
        epochs={inspected?.epochs ? { values: inspected.epochs.values, label: inspected.epochs.label } : undefined} epoch={state.epoch} epochRunning={!!epochRun}
        onEpoch={(e) => { setEpochRun(null); update({ epoch: e }); }} onRunEpochs={() => (epochRun ? (setEpochRun(null), update({ epoch: undefined })) : inspected?.epochs && runEpochs(inspected.epochs.values))}
        yearScrub={yearDecades && inspected?.epochs ? { d: yearDecades, year: revealYear, eras: inspected.epochs.eras, onYear: (y) => { update({ epoch: undefined }); scrub(y); }, wrap } : undefined} onChange={(t) => { stopClock(); update({ t }); }} onRunDay={() => (run ? stopClock() : runDay())}
        lightOpts={{ overcast: !!looks.overcast, multiRelief: looks.hypso.enabled && looks.hypso.multidirectional }}
        exaggeration={terrainBase ? terrainBase * looks.terrain.exaggeration : undefined} onExaggeration={(v) => setTune((tn) => setPath(tn, 'fx.terrain.exaggeration', terrainBase ? v / terrainBase : v))} />;
}
