import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { progressAt } from './play-progress';

const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
const rule = (sel: string) => css.match(new RegExp(`(^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`))?.[2] ?? '';

/** The scroll read at the list's end: the step the list's middle falls on, with the card offsets shifted by `head`. */
function readAtEnd(cards: number, card: number, client: number, head: number) {
  const centres = Array.from({ length: cards }, (_, i) => head + i * card + card / 2);
  const max = cards * card - client;
  return Math.round(progressAt(max + client / 2, centres));
}

describe('the story card list measures its cards in its own scroll', () => {
  it('is positioned, so it is the cards\' offsetParent', () => {
    expect(rule('.play-list')).toMatch(/position: relative/);
  });
  it('reads the last step at the end of the list', () => {
    expect(readAtEnd(8, 133, 64, 0)).toBe(7);
    expect(readAtEnd(17, 133, 64, 0)).toBe(16);
  });
  it('read the step before the last when the offsets came from the panel (the bug: a 146 px head)', () => {
    expect(readAtEnd(8, 133, 64, 146)).toBe(6);
    expect(readAtEnd(17, 133, 64, 146)).toBe(15);
  });
});
