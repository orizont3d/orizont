import { describe, expect, it } from 'vitest';
import { drawTimewalkPanels, timewalkRunning } from './timewalk-panels';
import { yearAt } from '../../core/video-timeline/year-at';

// The years panel's pill reads "Pause" while the counter runs and "Play" while it waits, holds or has finished.
const ctx = (px = 8) => {
  const texts: string[] = [];
  const g = new Proxy({ fillText: (s: string) => { texts.push(s); }, measureText: (s: string) => ({ width: s.length * px }) } as Record<string, unknown>, {
    get: (o, k: string) => (k in o ? o[k] : () => undefined), set: () => true });
  return { g, texts };
};
const label = (year: number, running: boolean, lang: 'en' | 'ro') => {
  const { g, texts } = ctx();
  drawTimewalkPanels(g as never, 1080, 1350, '4x5', year, null, lang, {} as never, 1, { from: 1250, to: 2026 }, running);
  return texts.filter((t) => ['Play', 'Pause', 'Redă', 'Pauză'].includes(t));
};

describe('the TimeWalk pill follows the clip clock', () => {
  it('runs only between the first and the last year of an epochRun step', () => {
    expect(timewalkRunning(true, 1250, 1250, 2026)).toBe(false);   // the still before the counter
    expect(timewalkRunning(true, 1700, 1250, 2026)).toBe(true);
    expect(timewalkRunning(true, 2026, 1250, 2026)).toBe(false);   // finished
    expect(timewalkRunning(false, 1700, 1250, 2026)).toBe(false);  // a held year
    expect(timewalkRunning(true, NaN, 1250, 2026)).toBe(false);
  });
  it('draws the label of the state, in English and Romanian, one label only', () => {
    expect(label(1700, true, 'en')).toEqual(['Pause']);
    expect(label(1700, false, 'en')).toEqual(['Play']);
    expect(label(1700, true, 'ro')).toEqual(['Pauză']);
    expect(label(2026, false, 'ro')).toEqual(['Redă']);
  });
  it('is deterministic on the story clock: the same time, the same label, none of it from a wall clock', () => {
    const s = { steps: [{ at: 0, epochRun: true, fx: { reveal: { from: 1250, to: 2026, delay: 2 } } }], duration: 30 } as never;
    const at = (t: number) => { const y = yearAt(s, t, [1250, 2026], 100) as number; return label(y, timewalkRunning(true, y, 1250, 2026), 'en')[0]; };
    expect([at(0), at(1.9), at(5), at(5), at(29)]).toEqual(['Play', 'Play', 'Pause', 'Pause', 'Play']);
  });
});

// The kicker carries the app's name as the rest of the app writes it, in both languages, never the old two words
describe('the TimeWalk kicker names the app', () => {
  // `px`: the width of a character in the fake canvas (a 16 px semibold capital is about 10 px wide)
  const kicker = (lang: 'en' | 'ro', w: number, h: number, format: '16x9' | '4x5', px = 10) => {
    const { g, texts } = ctx(px);
    drawTimewalkPanels(g as never, w, h, format, 1700, null, lang, {} as never, 1, { from: 1250, to: 2026 }, false);
    return texts.slice(0, texts.indexOf(lang === 'ro' ? 'Cluj-Napoca prin timp' : texts.find((t) => t.startsWith('Cluj-Napoca'))!));
  };
  it('writes MapTheClouds Map Stories, in English and Romanian', () => {
    expect(kicker('en', 1080, 1350, '4x5').join(' ')).toBe('MAPTHECLOUDS MAP STORIES · DAY 18/30 · NULL');
    expect(kicker('ro', 1080, 1350, '4x5').join(' ')).toBe('MAPTHECLOUDS MAP STORIES · ZIUA 18/30 · NULL');
  });
  it('wraps in the narrow 16:9 column instead of running out of the panel', () => {
    const lines = kicker('en', 1920, 1080, '16x9');
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(' ')).toBe('MAPTHECLOUDS MAP STORIES · DAY 18/30 · NULL');
    for (const l of lines) expect(l.length * 10).toBeLessThanOrEqual(0.19 * 1920 - 40);
  });
});
