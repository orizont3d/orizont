import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cardLook, worstContrast, parseColor } from './clip-theme';

const css = readFileSync('src/index.css', 'utf8');
const rule = (sel: string) => css.match(new RegExp(`^${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`, 'm'))?.[1] ?? '';

describe('the tour\'s head card', () => {
  it('takes the cards\' glass and words, with no blur of the map behind it', () => {
    const head = rule('.play-head');
    expect(head).toMatch(/background: var\(--card-bg, var\(--surface-panel\)\)/);
    expect(head).toMatch(/color: var\(--card-text, var\(--text-primary\)\)/);
    expect(head).not.toMatch(/backdrop-filter|linear-gradient/);
    expect(rule('.play-head .muted')).toMatch(/var\(--card-muted/);
  });
  it('the card colours are set on the whole story panel, head included', () => {
    const src = readFileSync('src/ui/PlayStory.tsx', 'utf8');
    expect(src).toMatch(/<aside className=\{`play-story[^>]*style=\{vars\}>/);
    expect(src).not.toMatch(/className="play-list"[^>]*style=\{vars\}/);
  });
  it('civic: its dark words and teal key hold 4.5:1 on the head over a white map', () => {
    const look = cardLook({ panel: 'rgba(247, 250, 251, 0.97)', text: '#06141b', secondary: '#3f5661', muted: '#55707b', accent: '#0b6f86', bg: '#e6edf0' });
    const glass = parseColor(look.cardBg)!.rgb;
    for (const c of [look.text, look.muted, look.key]) expect(worstContrast(c, glass, '#e6edf0')).toBeGreaterThanOrEqual(4.5);
  });
});
