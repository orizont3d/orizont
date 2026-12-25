// The field's markup for the street search: APG combobox, the aria-live note, 44 px targets, RO / EN labels.
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { PlaceSearch } from './PlaceSearch';
import type { Place } from '../core/types';

const place = JSON.parse(readFileSync(new URL('../../../../places/cluj-napoca/place.json', import.meta.url), 'utf8')) as Place;
const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
const streets: [string, number, number, number, number, number, number][] = [['Strada Memorandumului', 23.59, 46.77, 23.59, 46.77, 23.59, 46.77]];

describe('street search field', () => {
  for (const lang of ['ro', 'en'] as const) {
    const html = renderToStaticMarkup(<PlaceSearch lang={lang} place={place} places={[place]} streets={streets} onGo={() => {}} />);
    it(`${lang}: combobox with a listbox, expanded state, no active option, a polite note`, () => {
      expect(html).toContain('role="combobox"');
      expect(html).toContain('aria-haspopup="listbox"');
      expect(html).toContain('aria-expanded="false"');
      expect(html).toContain('aria-autocomplete="list"');
      expect(html).toMatch(/role="listbox"/);
      expect(html).not.toContain('aria-activedescendant');
      expect(html).toMatch(/class="search-note[^"]*"[^>]*role="status"[^>]*aria-live="polite"/);
    });
    it(`${lang}: the label is in the language`, () => {
      expect(html).toContain(lang === 'ro' ? 'aria-label="Caută un loc"' : 'aria-label="Search a place"');
    });
  }
  it('the GeoNames credit is in the field, hidden until a town is listed', () => {
    const html = renderToStaticMarkup(<PlaceSearch lang="en" place={place} places={[place]} onGo={() => {}} />);
    expect(html).toMatch(/class="search-credit[^"]*" hidden="">Place names: GeoNames \(CC BY 4.0\)/);
  });
  it('options are at least 44 px high', () => { expect(css).toMatch(/\.search-results li \{[^}]*min-height: 44px/); });
});
