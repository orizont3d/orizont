import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import StartRing from './StartRing';
import type { Story } from '@orizont3d/viewer/core/stories';

const st = (id: string, day: number, challenge: string) => ({ id, day, place: 'cluj-napoca', challenge, title: { ro: id, en: id }, steps: [] }) as unknown as Story;

/** Each day button's text, tags stripped (its accessible name, as there is no aria-label). */
const dayNames = (html: string) => [...html.matchAll(/<li[^>]*><button[^>]*>(.*?)<\/button>/g)].map((m) => m[1].replace(/<[^>]+>/g, ''));

describe('the ring of the 30 days on the start page', () => {
  const stories = [st('a', 1, 'Points'), st('b', 2, 'Lines'), st('t', 0, 'Teaser')];
  it('is 30 buttons named by day and theme, one tab stop on today', () => {
    const html = renderToStaticMarkup(<StartRing stories={stories} lang="ro" reducedMotion onOpen={() => {}} onList={() => {}} today="2026-11-02" />);
    // The name starts with the card's visible text (number, theme), then the rest for screen readers.
    const names = dayNames(html);
    expect(names).toHaveLength(30);
    expect(names).toContain('1 Points, Ziua 1');
    expect(names).toContain('2 Lines, Ziua 2');
    expect(html).toMatch(/tabindex="0"[^>]*>(?:(?!<\/button>).)*>2<\/b>/);
    expect(names).toContain('30 Pen &amp; paper, Ziua 30, se publică pe 30 noiembrie');
    expect(html).not.toMatch(/<li[^>]*><button[^>]*aria-label=/);
    expect(html).toContain('Zilele ca listă');
  });
  it(' it is centred on story 1 and nothing is published', () => {
    const html = renderToStaticMarkup(<StartRing stories={stories} lang="en" reducedMotion onOpen={() => {}} onList={() => {}} today="2026-10-27" />);
    expect(dayNames(html)).toContain('1 Points, Day 1, published on 1 November');
    expect(html).not.toContain('class="is-past');
  });
  // The box style once reached the list's chip too (`.start-ring button`): it grew to the whole ring, an
  // opaque panel over the start globe. Only the day boxes take it; the chip stays a chip in its corner.
  it('gives the box style to the day boxes only, never to the list\'s chip', () => {
    const css = readFileSync(new URL('./start-ring.css', import.meta.url), 'utf8');
    expect(css).not.toMatch(/\.start-ring button\b/);
    expect(css).toMatch(/\.start-ring li > button \{[^}]*background/);
    expect(css).toMatch(/\.start-ring \.start-ring-list \{[^}]*position: absolute/);
  });
});
