import { describe, expect, it } from 'vitest';
import { dayCards, stripKey } from './day-strip';
import type { Story } from './stories';

const st = (id: string, day: number, place: string) => ({ id, day, place, title: { ro: id, en: id } }) as unknown as Story;

describe('the band of the 30 days', () => {
  it('has a card per day, the place\'s own story first, another place\'s otherwise, none where there is none', () => {
    const cards = dayCards([st('m3', 3, 'manhattan'), st('c3', 3, 'cluj-napoca'), st('m5', 5, 'manhattan')], 'cluj-napoca', '2026-10-21');
    expect(cards).toHaveLength(30);
    expect(cards[2].story?.id).toBe('c3');
    expect(cards[4].story?.id).toBe('m5');
    expect(cards[0].story).toBeNull();
    expect(cards[29].date).toBe('2026-11-30');
  });
  it('dims the days before their date', () => {
    const cards = dayCards([], 'x', '2026-11-03');
    expect(cards.filter((c) => c.published).map((c) => c.day)).toEqual([1, 2, 3]);
  });
  it('moves with the arrows, Home and End, inside the band', () => {
    expect(stripKey('ArrowRight', 3, 30)).toBe(4);
    expect(stripKey('ArrowLeft', 0, 30)).toBe(0);
    expect(stripKey('End', 3, 30)).toBe(29);
    expect(stripKey('Enter', 3, 30)).toBeNull();
  });
});
