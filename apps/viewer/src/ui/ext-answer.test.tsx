// @vitest-environment happy-dom
// The extension's answer under the search: the sentence, the question asked back as 44 px buttons, the price said in
// the open ("price unknown"), the list as a table, the sources; axe on it.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';
import { ExtAnswerView } from './AskAnswerView';
import { answerExt, parseExt, setBuyWords, type BuyRow, type BuyWords, type StopRow } from '../core/search-extinsa';
import WORDS from '../core/buy-words.json';

setBuyWords(WORDS as unknown as BuyWords);
import type { Entry } from '../core/ask';

const GAZ: Entry[] = [['Piața Unirii', 23.5896, 46.7697, 'square'], ['Grigorescu', 23.5391, 46.769, 'place']];
const STOPS: StopRow[] = [['n/1', 'Memorandumului', 23.588, 46.7695, ['24', '35']], ['n/2', 'Grigorescu Sud', 23.54, 46.7685, ['24', '9']]];
const BUY: BuyRow[] = [['n/10', 'Brutăria Unirii', 23.5899, 46.7699, 'shop/bakery', null, 'Mo-Fr 07:00-19:00'], ['n/11', null, 23.541, 46.7688, 'shop/bakery', 'Panemar', null]];
const data = { buy: { osm_extracted: '2026-11-21', rows: BUY }, stops: { osm_extracted: '2026-10-27', rows: STOPS } };

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ''; });
const show = (q: string, lang: 'en' | 'ro' = 'en', onChoice: (q: string) => void = () => {}) => {
  const a = answerExt(parseExt(q, GAZ, { stops: STOPS })!, lang, data, q);
  const el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el);
  act(() => root!.render(createElement('main', null, createElement(ExtAnswerView, { a, lang, fileName: 'cluj-napoca-cautare', onChoice }))));
  return el;
};

describe('the extension\'s answer', () => {
  it('the cheapest bread: the list by distance, the price unknown in the open, a table, the sources', async () => {
    const el = show('where can I buy the cheapest bread near Piata Unirii');
    expect(el.querySelector('[role="status"]')?.textContent).toBe('2 bakeries near Piața Unirii, the nearest first.');
    expect(el.textContent).toContain('Price unknown');
    expect(el.querySelector('details p')?.textContent).toContain('shop=bakery');
    expect(el.querySelectorAll('table tbody tr')).toHaveLength(2);
    expect(el.textContent).toContain('OpenStreetMap contributors (ODbL). processed 21 Nov 2026.');
    const r = await axe.run(el, { rules: { 'color-contrast': { enabled: false } } });
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });
  it('asked back: each kind a 44 px button that rewrites the question', () => {
    const got: string[] = [];
    const el = show('where can I buy fish near Piata Unirii', 'en', (q) => got.push(q));
    const buttons = [...el.querySelectorAll('button')];
    expect(buttons.map((b) => b.textContent).sort()).toEqual(['Pet Store', 'Seafood Shop']);
    expect(buttons.every((b) => b.style.minHeight === '44px')).toBe(true);
    act(() => buttons.find((b) => b.textContent === 'Seafood Shop')!.click());
    expect(got).toEqual(['where can I buy fish near Piata Unirii (Seafood Shop)']);
  });
  it('by bus, in Romanian', () => {
    const el = show('ce autobuz merge de la Piata Unirii la Grigorescu', 'ro');
    expect(el.querySelector('[role="status"]')?.textContent).toBe('Liniile care opresc și lângă Piața Unirii, și lângă Grigorescu: 24.');
    expect(el.querySelector('table')?.textContent).toContain('Memorandumului');
  });
});
