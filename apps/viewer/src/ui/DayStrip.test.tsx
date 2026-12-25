import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { DayStrip } from './DayStrip';
import type { Story } from '../core/stories';

const st = (id: string, day: number, place: string) => ({ id, day, place, title: { ro: `T${day}`, en: `T${day}` } }) as unknown as Story;

describe('DayStrip', () => {
  const html = renderToStaticMarkup(<DayStrip stories={[st('a', 1, 'cluj-napoca'), st('b', 2, 'manhattan')]} place="cluj-napoca" placeNames={{ manhattan: 'Manhattan' }} lang="en" active={st('a', 1, 'cluj-napoca')} onOpen={() => {}} onClose={() => {}} today="2026-11-01" />);
  it('is a named band of 30 buttons with one tab stop, on the open day', () => {
    expect(html).toContain('<nav class="panel day-strip" aria-label="The 30 days">');
    expect(html.match(/<li /g)).toHaveLength(30);
    expect(html.match(/tabindex="0"/g)).toHaveLength(1);
    expect(html).toMatch(/tabindex="0" aria-label="Day 01: T1" aria-current="true"/);
  });
  it('says the other place, the date of a later day and an empty day', () => {
    expect(html).toContain('aria-label="Day 02: T2 (Manhattan), published on 2 November"');
    expect(html).toMatch(/aria-label="Day 03: no story yet, published on 3 November" aria-disabled="true"/);
  });
});
