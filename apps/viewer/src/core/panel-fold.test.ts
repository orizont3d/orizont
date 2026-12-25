import { describe, expect, it } from 'vitest';
import { panelsOf, defaultFolded, PANELS } from './panel-layout';
import { foldBarCss, foldBarOn, parseFold, startsFolded, writeFold } from './panel-fold';

const store = (o: Record<string, string>) => ({ getItem: (k: string) => o[k] ?? null });

describe('the folded side panels (3.8)', () => {
  it('reads the link: none, one side, both, or nothing said', () => {
    expect(parseFold('?place=x')).toBeNull();
    expect(parseFold('?fold=left')).toEqual(['left']);
    expect(parseFold('?fold=stories,layers,Bad!')).toEqual(['stories', 'layers']);
    expect(parseFold('?fold=none')).toEqual([]);
  });
  it('the link wins over storage, storage over the screen', () => {
    expect(startsFolded('stories', '?fold=layers', false, store({ 'od-fold-stories': '1' }))).toBe(false);
    expect(startsFolded('stories', '', false, store({ 'od-fold-stories': '1' }))).toBe(true);
    expect(startsFolded('stories', '', true, store({ 'od-fold-stories': '0' }))).toBe(false);
    expect(startsFolded('stories', '', true, store({}))).toBe(true);
    expect(startsFolded('layers', '', false, null)).toBe(false);
    expect(startsFolded('layers', '', false, null, false)).toBe(true);
  });
  it('storage that throws is the screen\'s default', () => {
    const bad = { getItem: () => { throw new Error('off'); } };
    expect(startsFolded('stories', '', true, bad)).toBe(true);
    expect(startsFolded('stories', '', false, bad)).toBe(false);
  });
  it('writes the link only when it differs from the default, keeping the rest', () => {
    expect(writeFold('?place=x', ['stories'], [])).toBe('?place=x&fold=stories');
    expect(writeFold('?place=x&fold=stories', [], [])).toBe('?place=x');
    expect(writeFold('?place=x', [], ['stories', 'layers'])).toBe('?place=x&fold=none');
    expect(writeFold('?fold=stories,layers', ['stories', 'layers'], ['stories', 'layers'])).toBe('');
  });
  it('the layout list: one panel a side to start with, ordered, open by default, nothing folded by default', () => {
    expect(panelsOf('left').map((p) => p.id)).toEqual(['stories']);
    expect(panelsOf('right').map((p) => p.id)).toEqual(['layers']);
    expect(defaultFolded()).toEqual([]);
    const moved = PANELS.map((p) => (p.id === 'stories' ? { ...p, side: 'right' as const, order: 1, openByDefault: false } : p));
    expect(panelsOf('right', moved).map((p) => p.id)).toEqual(['layers', 'stories']);
    expect(defaultFolded(moved)).toEqual(['stories']);
  });
});

describe('the folded bar', () => {
  it('is off by default, on with its flag or with the regrouped panels', () => {
    expect(foldBarOn('')).toBe(false);
    expect(foldBarOn('?place=cluj-napoca&fold=layers')).toBe(false);
    expect(foldBarOn('?f=panouri-pliabile')).toBe(true);
    expect(foldBarOn('?f=adnotari,panouri-pliabile')).toBe(true);
    expect(foldBarOn('?f=panouri-noi')).toBe(true);
    expect(foldBarOn('?f=panouri')).toBe(false);
  });
  it('its stylesheet has no motion, a 44 px bar, and hides in map only and in the photo mode', () => {
    const css = foldBarCss();
    expect(css).not.toMatch(/transition|animation/);
    expect(css).toContain('width: 44px');
    expect(css).toContain('html.od-map-only .panel-fold-bar');
    expect(css).toContain('.is-photo .panel-fold-bar');
    // the controls beside the right panel follow it to the bar, only on a wide screen (a phone has the bottom sheet)
    expect(css).toMatch(/html\.od-fold-right \.app-shell:not\(\.is-narrow\) \.tool-column/);
    expect(css).toMatch(/\.od-panels \{ right: calc\(var\(--gutter\) \+ 44px/);
  });
  it('every foldable panel has a short title for its bar, in both languages', () => {
    for (const p of PANELS) if (p.foldable) { expect(p.title.en).toBeTruthy(); expect(p.title.ro).toBeTruthy(); }
  });
});
