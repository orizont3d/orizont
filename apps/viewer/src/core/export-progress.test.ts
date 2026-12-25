// The ending's own progress in the video export: a long hold of the end card reports as it goes, so the dialog and
// anything that watches it see the export working.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { END_REPORT_EVERY, endProgress } from './export-progress';

/** Every report of an ending of `n` frames, `flyN` of them drawn with the map. */
const reports = (flyN: number, n: number) => Array.from({ length: n - flyN }, (_, i) => endProgress(flyN + i, flyN, n)).filter((r): r is { frame: number; total: number } => !!r);

describe('the ending reports its own frames', () => {
  it('396 end frames (a 1.1 s fade and a 12.1 s hold at 30 frames a second): the first, every 5th and the last', () => {
    const r = reports(0, 396);
    expect(r[0]).toEqual({ frame: 1, total: 396 });
    expect(r.at(-1)).toEqual({ frame: 396, total: 396 });
    expect(r.map((x) => x.frame).slice(1, 4)).toEqual([5, 10, 15]);
    expect(r.length).toBe(1 + Math.floor(396 / END_REPORT_EVERY) + 1);
    // never more than END_REPORT_EVERY frames between two reports
    const frames = r.map((x) => x.frame);
    expect(Math.max(...frames.slice(1).map((f, i) => f - frames[i]))).toBeLessThanOrEqual(END_REPORT_EVERY);
  });
  it('the frames drawn with the map (the fly-out) are not counted again: the ending starts at 1 after them', () => {
    const r = reports(60, 456);
    expect(r[0]).toEqual({ frame: 1, total: 396 });
    expect(r.at(-1)).toEqual({ frame: 396, total: 396 });
    expect(endProgress(59, 60, 456)).toBeNull();
    expect(endProgress(456, 60, 456)).toBeNull();
  });
  it('a short ending still says its first and its last frame; no ending says nothing', () => {
    expect(reports(0, 1)).toEqual([{ frame: 1, total: 1 }]);
    expect(reports(0, 4)).toEqual([{ frame: 1, total: 4 }, { frame: 4, total: 4 }]);
    expect(reports(0, 0)).toEqual([]);
    expect(endProgress(0, 30, 30)).toBeNull();
  });
});

describe('the export dialog says it', () => {
  const dialog = readFileSync(new URL('../ui/VideoExport.tsx', import.meta.url), 'utf8');
  it('the ending\'s loop reports through endProgress, after the frame is handed to the encoder', () => {
    const loop = dialog.slice(dialog.indexOf('for (let e = flyN; e < n && !cancel.current; e++)'));
    const add = loop.indexOf('source.add(endAt + e / FPS'), report = loop.indexOf('endProgress(e, flyN, n)');
    expect(add).toBeGreaterThan(0);
    expect(report).toBeGreaterThan(add);
    expect(loop.slice(report, report + 200)).toContain('setProgress({ frame: frames + flyN, total: frames + flyN, end: ended })');
  });
  it('the progress bar carries the ending\'s frame for whoever watches the page, and the line reads it in both languages', async () => {
    expect(dialog).toContain('data-end-frame={progress.end?.frame} data-end-total={progress.end?.total}');
    expect(dialog).toContain('${t.endFrame} ${progress.end.frame} ${t.of} ${progress.end.total}');
    const { en } = await import('../i18n/en'), { ro } = await import('../i18n/ro');
    expect(en.videoExport.endFrame).toBe('end frame');
    expect(ro.videoExport.endFrame).toBe('cadrul de final');
  });
});
