import { describe, expect, it } from 'vitest';
import { COPY, ODBL_DEFAULT, odblOn } from './copy';

describe('"How it is made" words', () => {
  const all = (o: unknown): string[] => (typeof o === 'string' ? [o] : Array.isArray(o) ? o.flatMap(all) : o && typeof o === 'object' ? Object.values(o).flatMap(all) : []);
  it('says the same in both languages', () => {
    expect(COPY.ro.stages).toHaveLength(COPY.en.stages.length);
    expect(COPY.ro.reading).toHaveLength(COPY.en.reading.length);
    expect(Object.keys(COPY.ro).sort()).toEqual(Object.keys(COPY.en).sort());
  });
  it('uses no long dashes and claims no standard the code does not use', () => {
    for (const s of all(COPY)) {
      expect(s, s).not.toMatch(/[\u2013\u2014]/);
      expect(s, s).not.toMatch(/\b(WMS|WFS|OGC)\b/);
    }
  });
  it('The ODbL sentence is on at launch; with the default off only with?f=odbl; it names the licence and the notice in both languages', () => {
    expect(ODBL_DEFAULT).toBe(true);
    expect(odblOn('')).toBe(true);
    expect(odblOn('?lang=ro')).toBe(true);
    expect(odblOn('', false)).toBe(false);
    expect(odblOn('?lang=ro', false)).toBe(false);
    expect(odblOn('?f=odbl', false)).toBe(true);
    expect(odblOn('?lang=ro&f=x,ODBL', false)).toBe(true);
    for (const l of ['en', 'ro'] as const) {
      expect(COPY[l].odbl).toMatch(/Open Database License \(ODbL\) 1\.0/);
      expect(COPY[l].odbl).toContain('© OpenStreetMap contributors');
    }
  });
  it('the source code links the public repository in both languages', () => {
    for (const l of ['en', 'ro'] as const) expect(COPY[l].open[0].link).toEqual({ href: 'https://github.com/orizont3d/orizont', label: 'github.com/orizont3d/orizont' });
    expect(COPY.en.open[0].text).toMatch(/Source code:$/);
    expect(COPY.ro.open[0].text).toMatch(/Codul sursă:$/);
    // the address lives only in `link`, never typed into a sentence
    for (const s of all(COPY)) if (!s.startsWith('https://') && s !== 'github.com/orizont3d/orizont') expect(s, s).not.toMatch(/github\.com/);
  });
});
