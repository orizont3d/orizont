import { describe, expect, it } from 'vitest';
import { readState } from './url-state';
import { themeIds } from './config';
import { PUBLIC_THEMES } from '../../scripts/public-content';
import STYLE_LEVELS from './style-levels.json';
import { CHOSEN_STYLE_KEY, readChosenStyle, saveChosenStyle, startTheme } from './chosen-style';

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }; };
const known = (t: string) => ['macheta', 'noapte', 'realism-max'].includes(t);

describe('the chosen map style, kept in this browser only (od-style)', () => {
  it('keeps only a theme id, under od-style', () => {
    const s = mem();
    saveChosenStyle('noapte', s);
    expect([...s.m.entries()]).toEqual([[CHOSEN_STYLE_KEY, 'noapte']]);
    expect(CHOSEN_STYLE_KEY).toBe('od-style');
    saveChosenStyle('<script>', s);
    expect(s.m.get(CHOSEN_STYLE_KEY)).toBe('noapte');
  });
  it('reads back a theme this build has, else null', () => {
    const s = mem();
    expect(readChosenStyle(known, s)).toBeNull();
    s.setItem(CHOSEN_STYLE_KEY, 'noapte');
    expect(readChosenStyle(known, s)).toBe('noapte');
    s.setItem(CHOSEN_STYLE_KEY, 'lab-private');
    expect(readChosenStyle(known, s)).toBeNull();
    s.setItem(CHOSEN_STYLE_KEY, 'Bad Id');
    expect(readChosenStyle(known, s)).toBeNull();
  });
  it('storage off: nothing kept, nothing thrown', () => {
    const off = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    expect(readChosenStyle(known, off)).toBeNull();
    expect(() => saveChosenStyle('noapte', off)).not.toThrow();
    expect(readChosenStyle(known, null)).toBeNull();
  });
  it('theme= in the link wins, then a story\'s own theme, then the kept style, then the default', () => {
    expect(startTheme('?place=manhattan&theme=macheta', 'macheta', null, 'noapte')).toBe('macheta');
    expect(startTheme('?story=x', 'macheta', 'realism-max', 'noapte')).toBe('realism-max');
    expect(startTheme('?place=manhattan', 'macheta', null, 'noapte')).toBe('noapte');
    expect(startTheme('?place=manhattan', 'macheta', null, null)).toBe('macheta');
  });
});

describe('a ?theme= link to a public theme outside the Style picker still opens in it', () => {
  for (const id of ['cybercity-posted', 'civic-posted', 'blueprint', 'realism-today']) it(id, () => {
    expect(PUBLIC_THEMES).toContain(id);
    expect(themeIds).toContain(id);
    expect(STYLE_LEVELS.levels.flatMap((l) => l.variants.map((v) => v.theme))).not.toContain(id);
    const search = `?place=cluj-napoca&theme=${id}`;
    const fromLink = readState(search, { place: 'x', theme: 'noapte' }).theme;
    expect(fromLink).toBe(id);
    expect(startTheme(search, fromLink, null, 'macheta')).toBe(id);
  });
});
