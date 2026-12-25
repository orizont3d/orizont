import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { PlaceSearch, escapeStep, moveActive } from './PlaceSearch';
import type { Place } from '../core/types';

const place = JSON.parse(readFileSync(new URL('../../../../places/cluj-napoca/place.json', import.meta.url), 'utf8')) as Place;

describe('PlaceSearch markup', () => {
  const html = renderToStaticMarkup(<PlaceSearch lang="ro" place={place} places={[place]} onGo={() => {}} className="big" />);
  it('the listbox is always there (aria-controls resolves), hidden while empty', () => {
    const id = /aria-controls="([^"]+)"/.exec(html)![1];
    expect(html).toMatch(new RegExp(`<ul id="${id}"[^>]*role="listbox"[^>]*hidden`));
  });
  it('maxLength 200, spellCheck off, nothing active, the root takes a class, a polite status', () => {
    expect(html).toContain('maxLength="200"');
    expect(html).toContain('spellCheck="false"');
    expect(html).not.toContain('aria-activedescendant');
    expect(html).toContain('class="place-search big"');
    expect(html).toMatch(/role="status"[^>]*aria-live="polite"/);
  });
});

describe('keyboard rules', () => {
  it('Escape closes an open list first, then clears', () => {
    expect(escapeStep(true)).toBe('close');
    expect(escapeStep(false)).toBe('clear');
  });
  it('ArrowDown from none reaches the first option; it stops at the last; ArrowUp stops at the first', () => {
    expect(moveActive(-1, 'ArrowDown', 3)).toBe(0);
    expect(moveActive(2, 'ArrowDown', 3)).toBe(2);
    expect(moveActive(0, 'ArrowUp', 3)).toBe(0);
  });
});
