// Play's map has no padding while it runs (the export's has none); the app's comes back after.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { unpadForPlay } from './play-padding';

const fake = (p: { top: number; bottom: number; left: number; right: number }) => {
  let pad = { ...p };
  const sets: unknown[] = [];
  return { m: { getPadding: () => pad, setPadding: (x: typeof pad) => { sets.push(x); pad = { ...x }; return undefined as never; } } as never, now: () => pad, sets };
};

describe('the map padding during Play (note 14)', () => {
  it('a padding left by the start globe goes while Play runs and comes back after', () => {
    const f = fake({ top: 0, bottom: 0, left: 80, right: 0 });
    const back = unpadForPlay(f.m);
    expect(f.now()).toEqual({ top: 0, bottom: 0, left: 0, right: 0 });
    back();
    expect(f.now()).toEqual({ top: 0, bottom: 0, left: 80, right: 0 });
  });
  it('a map without padding is left alone', () => {
    const f = fake({ top: 0, bottom: 0, left: 0, right: 0 });
    unpadForPlay(f.m)();
    expect(f.sets).toEqual([]);
  });
  it('Play uses it, after the ending\'s own view is put back (its effect declared later, so it runs last on close)', () => {
    const src = readFileSync(new URL('../ui/ClipPreview.tsx', import.meta.url), 'utf8');
    expect(src.indexOf('unpadForPlay(')).toBeGreaterThan(src.indexOf('const restoreView = '));
  });
});
