import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { AnyCity, StepView } from './AnyCity';
import { composeStudy, fmt, people, type IndexRow, type UatStudy } from '../core/any-city';

const OUT = resolve(import.meta.dirname, '../../../../build/uat-study');
const lot = existsSync(resolve(OUT, 'index.json'));
const idx: IndexRow[] = lot ? JSON.parse(readFileSync(resolve(OUT, 'index.json'), 'utf8')) : [];
const study = (name: string): UatStudy => JSON.parse(readFileSync(resolve(OUT, `${idx.find((r) => r.name === name)!.s}.json`), 'utf8'));
const html = (d: UatStudy, lang: 'ro' | 'en') => composeStudy(d).map((s) => renderToStaticMarkup(createElement(StepView, { step: s, study: d, lang }))).join('');

describe('AnyCity', () => {
  it('opens as an empty screen with one button and nothing else', () => {
    const h = renderToStaticMarkup(createElement(AnyCity, { lang: 'en' }));
    expect(h).toContain('Pick a city');
    expect(h.match(/<button/g)).toHaveLength(1);
    expect(h).not.toContain('<section');
  });
  describe.runIf(lot)('on three different units of the lot', () => {
    for (const name of ['Brașov', 'Săcele', 'Florești']) {
      it(`${name}: every figure on the page is the file's, and there is no NaN`, () => {
        const d = study(name);
        const h = html(d, 'en');
        expect(h).not.toMatch(/NaN|undefined|Infinity/);
        expect(h).toContain(people(d.pop_2021, 'en') as string);
        expect(h).toContain(`${fmt(d.perimeter_km, 'en', 1)} km`);
        for (const n of d.neighbours) { expect(h).toContain(n.name); expect(h).toContain(`${fmt(n.km, 'en', 1)} km`); }
        expect(h.match(/<section/g)).toHaveLength(d.neighbours.length ? 5 : 1);
        expect(h).toContain('aria-label');
      });
    }
    it('a missing 2011 count is said, in Romanian too, never drawn as a figure', () => {
      const d = study('Brașov');
      d.neighbours[0] = { ...d.neighbours[0], pop_2011: null, change_pct: null };
      const h = html(d, 'ro');
      expect(h).toContain('fără număr în recensământul 2011');
      expect(h).not.toMatch(/NaN|undefined/);
    });
  });
});
