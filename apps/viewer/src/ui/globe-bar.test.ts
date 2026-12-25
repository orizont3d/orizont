// @vitest-environment happy-dom
// On the globe the bar names no place, and the line for screen readers says the globe, not the place and theme of the
// map kept behind it ("Cluj-Napoca, Night theme" while the visitor looks at the globe). Inside a place both stay as
// they were.
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { places, resolveTheme } from '../core/config';
import { text } from '../i18n';
import type { Lang } from '../core/types';
import { TopHud } from './TopHud';
import { mapLabel, viewSummary } from './format';

const cluj = places['cluj-napoca'];
const theme = resolveTheme('noapte');
const others = Object.values(places).filter((p) => p.id !== 'cluj-napoca').slice(0, 3);
const all = [cluj, ...others];
const switcher = createElement('button', { type: 'button', className: 'place-switch' }, `${cluj.name.en} ▾`);

function bar(home: boolean, simple: boolean, lang: Lang = 'en') {
  return renderToStaticMarkup(createElement(TopHud, {
    lang, state: { place: cluj.id, theme: theme.id, home } as never, place: cluj, places: all, themes: [theme],
    timeLabel: '12:00', sunLabel: 'sun', onChange: () => {}, simple, onKeys: simple ? () => {} : undefined,
    placeSwitch: simple ? switcher : undefined,
  }));
}

describe('the bar on the globe and in a place', () => {
  for (const simple of [true, false]) for (const lang of ['en', 'ro'] as const) {
    it(`${simple ? 'simple' : 'full'} bar (${lang}): no place's name on the globe`, () => {
      const html = bar(true, simple, lang);
      for (const p of all) expect(html).not.toContain(p.name[lang]);
      expect(html).not.toContain('<select><option');
    });
  }
  it('simple bar in a place: the switcher with the place, as before', () => {
    expect(bar(false, true)).toContain(`${cluj.name.en} ▾`);
  });
  it('full bar in a place: the place list and the place in the objective cell, as before', () => {
    const html = bar(false, false);
    expect(html).toContain(`<option value="${cluj.id}" selected="">${cluj.name.en}</option>`);
    expect(html).toContain(`<strong>${cluj.name.en}</strong>`);
  });
});

describe('the screen reader line on the globe and in a place', () => {
  for (const lang of ['en', 'ro'] as const) {
    it(`on the globe (${lang}): the globe's own line, no place or theme`, () => {
      const line = viewSummary(true, cluj, theme, 3, lang);
      expect(line).toBe(text(lang, 'shell.summaryGlobe'));
      for (const p of all) expect(line).not.toContain(p.name[lang]);
      expect(line).not.toContain(theme.name[lang]);
    });
    it(`in a place (${lang}): the place, the theme and the layers, as before`, () => {
      expect(viewSummary(false, cluj, theme, 3, lang)).toBe(text(lang, 'shell.summary', { place: cluj.name[lang], theme: theme.name[lang], n: 3 }));
      expect(viewSummary(false, cluj, theme, 3, lang)).toContain(cluj.name[lang]);
    });
  }
  it('the globe line is the existing string, unchanged', () => {
    expect(text('en', 'shell.summaryGlobe')).toBe('The globe. Pick a place to play its map stories.');
    expect(text('ro', 'shell.summaryGlobe')).toBe('Globul. Alege un loc ca să-i vezi poveștile.');
  });
});

describe("the map's accessible name", () => {
  it('on the globe: "Map: world" / "Hartă: glob", never a place', () => {
    expect(mapLabel(true, cluj, 'en')).toBe('Map: world');
    expect(mapLabel(true, cluj, 'ro')).toBe('Hartă: glob');
    for (const lang of ['en', 'ro'] as const) for (const p of all) expect(mapLabel(true, cluj, lang)).not.toContain(p.name[lang]);
  });
  it('in a place: the place name, as before', () => {
    expect(mapLabel(false, cluj, 'en')).toBe(`Map: ${cluj.name.en}`);
    expect(mapLabel(false, cluj, 'ro')).toBe(`Hartă: ${cluj.name.ro}`);
  });
});
