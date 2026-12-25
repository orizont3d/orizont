// @vitest-environment happy-dom
// The public build without the question service. The "simpler answer for now" note belongs to a local answer only (a
// table the local rule did count); an error or a refusal never carries it. A kind only the service counts says it is
// not available yet, in both languages.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { AskAnswerView, BRIEF } from './AskAnswerView';
import { ASK_T, type LocalResult } from './ask-run';
import { KINDS } from '../core/ask';
import { serviceOnly } from '../core/search-ask';
import { text } from '../i18n';
import type { Place } from '../core/types';

const place = JSON.parse(readFileSync('../../places/cluj-napoca/place.json', 'utf8')) as Place;
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ''; });
const show = (result: LocalResult, lang: 'en' | 'ro') => {
  const el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el);
  act(() => root!.render(createElement('main', null, createElement(AskAnswerView, { lang, place, manifest: null, served: null, result, localNote: true }))));
  return el.textContent ?? '';
};
const school = KINDS.find((k) => k.id === 'school')!;
const local: LocalResult = { q: { kind: school, metres: 750, minutes: 10, place: ['Piața Unirii', 23.59, 46.77, 'square'] }, hits: [{ id: 'n/1', name: 'Școala 1', kind: 'school', m: 120 }] };

describe('the local answer note,', () => {
  for (const lang of ['en', 'ro'] as const) {
    it(`${lang}: the note is there beside a local answer`, () => {
      const t = show(local, lang);
      expect(t).toContain(BRIEF[lang].local);
      expect(t).toContain('Școala 1');
    });
    it(`${lang}: no note beside the service-only refusal, the failed text or a missing part`, () => {
      for (const error of [text(lang, 'story.onlyTheQueryServiceCounts'), ASK_T[lang].failed, String(ASK_T[lang].missing.distance)]) {
        const t = show({ error }, lang);
        expect(t).toContain(error.slice(0, 30));
        expect(t).not.toContain(BRIEF[lang].local);
        expect(t).not.toContain(ASK_T[lang].local);
        act(() => root?.unmount()); root = null; document.body.innerHTML = '';
      }
    });
  }
  it('a kind only the service counts says "not available yet", in English and Romanian', () => {
    expect(text('en', 'story.onlyTheQueryServiceCounts')).toBe('Not available yet: only the question service can count this.');
    expect(text('ro', 'story.onlyTheQueryServiceCounts')).toBe('Inca indisponibil: doar serviciul de intrebari poate numara asta.');
    expect(serviceOnly('how many pharmacies within 10 minutes walk of Piata Unirii')).toBe(true);
    expect(serviceOnly('cate parcuri sunt la 10 minute de Piata Unirii')).toBe(true);
    expect(serviceOnly('how many schools within 10 minutes walk of Piata Unirii')).toBe(false);
  });
});
