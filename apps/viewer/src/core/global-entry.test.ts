// The global view's switch on the start globe. Off on every load; the link carries `global=1` while it is on and only
// then; a story link, an embed and an export are left as they were (no switch, and no live read in an export).
import { describe, expect, it } from 'vitest';
import { globalEntryOffered, globalViewActive, quakesRead } from './global-entry';
import { readState, writeState } from './url-state';
import type { AppState } from './types';

const defaults = { place: 'cluj-napoca', theme: 'civic' };
const globe: AppState = { place: 'cluj-napoca', theme: 'noapte', modules: [], view: 'map', home: true };

describe('the global view switch', () => {
  it('is off on a plain load: the state has no global, the link has none', () => {
    const s = readState('', defaults);
    expect(s.global).toBeUndefined();
    expect(globalViewActive(s.global, '')).toBe(false);
    expect(writeState(s)).not.toMatch(/global/);
  });
  it('`?global=1` still turns it on, and only the value 1 does', () => {
    expect(readState('?global=1', defaults).global).toBe(true);
    for (const q of ['?global=0', '?global=true', '?global=', '?global']) expect(readState(q, defaults).global, q).toBeUndefined();
  });
  it('the link follows the switch on the start globe: global=1 added when on, gone when off', () => {
    expect(writeState({ ...globe, global: true })).toMatch(/[?&]global=1(&|$)/);
    expect(writeState({ ...globe, global: undefined })).not.toMatch(/global/);
    expect(writeState({ ...globe, global: true, lang: 'ro' })).toBe('?home=1&l=ro&global=1');
    // a link read back gives the same switch
    expect(readState(writeState({ ...globe, global: true }), defaults).global).toBe(true);
  });
  it('a story or a place link is not changed by it', () => {
    const story = readState('?story=cluj-1&place=cluj-napoca', defaults);
    expect(story.home).toBeUndefined();
    expect(story.global).toBeUndefined();
    expect(writeState({ ...story, global: true })).not.toMatch(/global/);
    expect(writeState({ ...globe, home: undefined, global: true })).not.toMatch(/global/);
  });
  it('the public build holds the whole live view for now: no switch, and global=1 reads nothing', () => {
    for (const q of ['', '?global=1', '?global=1&l=ro']) expect(globalEntryOffered(q, true), q).toBe(false);
    expect(globalViewActive(true, '?global=1', true)).toBe(false);
    expect(globalEntryOffered('', false)).toBe(true);
    expect(globalViewActive(true, '?global=1', false)).toBe(true);
    // and no earthquake read on the start screen of the public build; the dev server reads them on the start screen only
    expect(quakesRead(true, true)).toBe(false);
    expect(quakesRead(true, false)).toBe(true);
    expect(quakesRead(false, false)).toBe(false);
  });
  it('is offered on a normal page, never in an export, a cut or an embed', () => {
    expect(globalEntryOffered('')).toBe(true);
    expect(globalEntryOffered('?global=1&l=ro')).toBe(true);
    for (const q of ['?export=1', '?cut=a', '?embed=1', '?global=1&export=1']) expect(globalEntryOffered(q), q).toBe(false);
  });
  it('never reads live in an export, even with global=1 (spec R4: zero live requests)', () => {
    expect(globalViewActive(true, '?global=1')).toBe(true);
    expect(globalViewActive(true, '?global=1&export=1')).toBe(false);
    expect(globalViewActive(true, '?global=1&cut=x')).toBe(false);
    expect(globalViewActive(false, '?global=1')).toBe(false);
  });
});
