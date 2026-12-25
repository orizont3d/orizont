// The app's running clocks (App): the light's clock running from one time to another, the growth counter of the reveal by
// year, and the start globe's earthquakes for the time machine's moment.
import { useEffect, useState } from 'react';
import { quakesSource, readLive } from '../core/live-source';
import { quakesRead } from '../core/global-entry';
import type { AppState } from '../core/types';
import { placeTime, wallClock } from '../core/time';
import { exporting } from '../core/anim-clock';
import { yearAfter } from '../core/reveal';
import { clockShareCurve } from '../core/clock-curve';
import type { Quake } from '../core/quakes';
import type { FxValues } from '../core/fx';

type Update = (patch: Partial<AppState>) => void;

/** The clock can run from one local time to another over a few seconds (a story step with t2, or "play the day"). */
export function useClockRun(timezone: string, update: Update) {
  const [run, setRun] = useState<{ from: string; to: string; seconds: number; started: number; curve?: [number, number][]; tSlow?: number } | null>(null);
  const runClock = (from: string, to: string, seconds: number, curve?: [number, number][], tSlow?: number) => setRun({ from, to, seconds, started: performance.now(), curve, tSlow });
  const stopClock = () => setRun(null);
  useEffect(() => {
    if (!run) return;
    const a = placeTime(run.from, timezone).getTime();
    const b = placeTime(run.to, timezone).getTime();
    let raf = 0;
    let last = '';
    const tick = (now: number) => {
      const k = clockShareCurve(Math.min(1, (now - run.started) / (run.seconds * 1000)), run.tSlow, run.curve);
      const w = wallClock(new Date(a + (b - a) * k), timezone);
      const iso = `${w.date}T${String(w.hours).padStart(2, '0')}:${String(w.minutes).padStart(2, '0')}`;
      if (iso !== last) { last = iso; update({ t: iso }); }
      if (k < 1) raf = requestAnimationFrame(tick);
      else setRun(null);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, timezone]);
  return { run, runClock, stopClock };
}

/** "Play the growth": the counter's year and the epoch it has passed, from the first epoch to the last. */
export function useEpochRun(revealLook: FxValues['reveal'], reducedMotion: boolean, update: Update) {
  const [epochRun, setEpochRun] = useState<{ values: number[]; i: number } | null>(null);
  const [revealYear, setRevealYear] = useState<number | null>(null);
  useEffect(() => {
    if (!epochRun) { setRevealYear(null); return; }
    const values = epochRun.values;
    if (reducedMotion) {
      const timer = window.setTimeout(() => {
        if (epochRun.i < values.length) { update({ epoch: values[epochRun.i] }); setEpochRun({ ...epochRun, i: epochRun.i + 1 }); }
        else { update({ epoch: undefined }); setEpochRun(null); }
      }, epochRun.i === 0 ? 0 : 800);
      return () => window.clearTimeout(timer);
    }
    if (exporting()) return;
    const look = revealLook;
    const from = values[0], to = values[values.length - 1];
    const t0 = performance.now();
    let raf = 0, lastEpoch: number | undefined;
    const tick = () => {
      const sec = (performance.now() - t0) / 1000;
      const y = yearAfter(from, to, look.yearsPerSecond, sec);
      setRevealYear(y);
      const passed = [...values].filter((v) => v <= y).pop();
      if (passed !== undefined && passed !== lastEpoch) { lastEpoch = passed; update({ epoch: passed }); }
      if (y >= to && sec >= (to - from) / look.yearsPerSecond + look.hold) { update({ epoch: undefined }); setEpochRun(null); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [epochRun, reducedMotion]);
  const runEpochs = (values: number[]) => setEpochRun({ values, i: 0 });
  // The year slider sets the reveal's year by hand (a run stops; null ends the reveal).
  const [scrubYear, setScrubYear] = useState<number | null>(null);
  const scrub = (y: number | null) => { setEpochRun(null); setScrubYear(y); };
  return { epochRun, setEpochRun, revealYear: epochRun ? revealYear : scrubYear, runEpochs, scrub };
}

/** The earthquakes of the 30 days before the moment (the past day when live), on the start screen only; never in the
 *  public build while its live view is held (core/global-entry.ts quakesRead). */
export function useQuakes(home: boolean, when: Date | null) {
  const [quakes, setQuakes] = useState<Quake[]>([]);
  useEffect(() => {
    if (!quakesRead(home)) return;
    let stale = false;
    // G2 through the live-source contract: null = no data, nothing shown (never the old ones); live-status is told.
    readLive(quakesSource(), { bbox: [-180, -90, 180, 90] }, when)
      .then((snap) => { if (!stale) setQuakes(snap?.items ?? []); });
    return () => { stale = true; };
  }, [home, when]);
  return quakes;
}
