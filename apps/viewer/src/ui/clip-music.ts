import { useEffect, useRef, useState } from 'react';
import { PUBLIC } from '../core/public-build';

export interface Duck { at: number; seconds: number; db: number; in?: number; out?: number }
/** `duck`, level changes on the clip's clock. */
export interface ClipMusic { file: string; lufs?: number; sourceLufs?: number; fadeIn?: number; at?: Record<string, number>; loop?: boolean; duck?: Duck[] }

/** The duck's gain at clip second `t` (1 none). Pure. */
export function duckGain(duck: Duck[] | undefined, t: number): number {
  let g = 1;
  for (const d of duck ?? []) {
    if (!(d.seconds > 0) || !d.db) continue;
    const k = Math.min(1, Math.max(0, (t - d.at) / Math.max(0.01, d.in ?? 0.5))) * Math.min(1, Math.max(0, (d.at + d.seconds - t) / Math.max(0.01, d.out ?? 0.5)));
    g *= 1 + (10 ** (d.db / 20) - 1) * k;
  }
  return g;
}

const KEY = 'od.clipMuted';
const readMuted = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
const writeMuted = (v: boolean) => { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* kept for this visit only */ } };

/** The level (0..1) at `pos` seconds into the track: the gain from the track's loudness to the target, the fade-in. Pure. */
export function musicLevel(m: ClipMusic, pos: number): number {
  const gain = Math.min(1, 10 ** (((m.lufs ?? -29) - (m.sourceLufs ?? -16)) / 20));
  const fade = m.fadeIn && m.fadeIn > 0 ? Math.min(1, Math.max(0, pos / m.fadeIn)) : 1;
  return gain * fade * duckGain(m.duck, pos + (m.at?.full ?? 0));
}

/** Where the track should stand at clip second `t` (null: silent then). Pure. */
export function musicPosition(m: ClipMusic, cut: string, t: number): number | null {
  const at = m.at?.[cut] ?? m.at?.full ?? 0;
  return t >= at ? t - at : null;
}

export function useClipMusic(track: ClipMusic | undefined, cut: string, clock: { current: number }, playing: boolean) {
  // The tracks are served by the dev server only (/__music, scripts/serve-data.ts; the export reads the files
  // itself). The public build has none, so it asks for none: no 404 per story, no mute button for a silence.
  const music = PUBLIC ? undefined : track;
  const [muted, setMuted] = useState(readMuted);
  const audio = useRef<HTMLAudioElement | null>(null);
  // the tracks are not in the repository (docs/WRITING-A-STORY.md): without the file there is no sound button
  const [missing, setMissing] = useState<string | null>(null);
  useEffect(() => {
    if (!music?.file) return;
    const name = music.file.split('/').pop() ?? '';
    const a = new Audio(`/__music/${encodeURIComponent(name)}`);
    a.preload = 'auto';
    a.addEventListener('error', () => { if (audio.current === a) setMissing(music.file); });
    a.loop = !!music.loop;
    audio.current = a;
    return () => { a.pause(); a.removeAttribute('src'); a.load(); audio.current = null; };
  }, [music?.file]);
  useEffect(() => {
    const a = audio.current;
    if (!a || !music) return;
    const tick = () => {
      const pos = musicPosition(music, cut, clock.current);
      const on = playing && !muted && pos !== null && (Number.isNaN(a.duration) || pos < a.duration || !!music.loop);
      if (!on) { if (!a.paused) a.pause(); return; }
      const want = music.loop && a.duration > 0 ? pos! % a.duration : pos!;
      if (Math.abs(a.currentTime - want) > 0.3) a.currentTime = want;
      a.volume = musicLevel(music, pos!);
      if (a.paused) void a.play().catch(() => undefined);
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => { window.clearInterval(id); a.pause(); };
  }, [music, cut, clock, playing, muted]);
  // M mutes / unmutes (not while typing, not on a held key).
  useEffect(() => {
    if (!music?.file) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== 'm' && e.key !== 'M') || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      setMuted((v) => { writeMuted(!v); return !v; });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [music?.file]);
  const toggle = () => setMuted((v) => { writeMuted(!v); return !v; });
  return { has: !!music?.file && missing !== music.file, muted, toggle };
}
