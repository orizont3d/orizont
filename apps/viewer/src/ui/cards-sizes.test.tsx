import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Home } from './Home';
import type { Place } from '../core/types';
import { expandCustomMedia } from '@orizont3d/viewer/core/breakpoints';

const css = (f: string) => expandCustomMedia(readFileSync(f, 'utf8'));
const base = { days: { x: 3 }, onPick: () => {}, onTour: () => {}, quakes: [], onWhen: () => {}, onShow: () => {} };
const place = { id: 'x', name: { en: 'X', ro: 'X' }, country: 'RO', center: [0, 0] } as unknown as Place;

describe('the cards\' sizes and words', () => {
  it('the place card\'s source line is 12 px, not 10', () => {
    const src = css('src/ui/PlaceCard.tsx');
    expect(src).toContain('fontSize: 12');
    expect(src).not.toMatch(/fontSize: 1[01]\b|fontSize: [0-9]\b/);
  });
  it('the Play on a place of the start list has its word, and is 44 px on a phone', () => {
    const html = renderToStaticMarkup(<Home lang="en" {...base} places={[place]} />);
    expect(html).toMatch(/class="chip home-play-text"[^>]*>.*Play<\/button>/);
    expect(css('src/index.css')).toMatch(/@media \(max-width: 599\.98px\) \{ \.home-play-text \{ min-height: 44px; \} \}/);
    expect(css('src/index.css')).toMatch(/\.home-play-text \{[^}]*min-height: 32px/);
  });
  it('the start card and the story rows: Play buttons 44 px, 12 px words; the step card\'s number and hint 12 px', () => {
    // The card's Play is the main action, 14 px (16 px on a phone), no longer 12 px
    expect(css('src/ui/first-screen.css')).toMatch(/\.start-play \{[^}]*min-height: 44px[^}]*font-size: 14px/);
    expect(css('src/index.css')).toMatch(/\.story-play \{[^}]*min-height: 44px/);
    expect(css('src/index.css')).toMatch(/\.play-card \.step-no \{ font-size: 12px/);
    expect(css('src/index.css')).toMatch(/\.home-moment ol \{[^}]*font-size: 12px/);
    expect(css('src/ui/simple-ui-css.ts')).not.toMatch(/font-size: 11px/);
  });
});
