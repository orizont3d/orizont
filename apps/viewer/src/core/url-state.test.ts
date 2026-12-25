import { describe, expect, it, vi } from 'vitest';
import { readState, writeState } from './url-state';

const defaults = { place: 'cluj-napoca', theme: 'civic' };

describe('url state', () => {
  it('falls back to defaults, on the start screen', () => {
    expect(readState('', defaults)).toEqual({ place: 'cluj-napoca', theme: 'civic', modules: [], view: 'map', home: true });
    expect(writeState({ place: 'cluj-napoca', theme: 'noapte', modules: [], view: 'map', home: true, lang: 'ro' })).toBe('?home=1&l=ro');
  });

  it('reads and writes a tour link', () => {
    const state = readState('?tour=cluj-napoca', defaults);
    expect(state.story).toBe('tour-cluj-napoca');
    expect(state.place).toBe('cluj-napoca');
    expect(state.home).toBeUndefined();
    expect(writeState({ ...state, theme: 'noapte' })).toContain('tour=cluj-napoca');
  });

  it('round-trips a full view', () => {
    const url = '?place=manhattan&theme=noapte&m=cladiri-3d,transport&cam=-73.97720,40.76810,15.20,-20,60&t=2026-11-01T21:30&sel=b/123&l=ro&view=list';
    const state = readState(url, defaults);
    expect(state.cam).toEqual({ lng: -73.9772, lat: 40.7681, zoom: 15.2, bearing: -20, pitch: 60 });
    expect(writeState(state)).toBe(url);
  });

  it('ignores a malformed camera', () => {
    expect(readState('?cam=1,2,x', defaults).cam).toBeUndefined();
  });
});

describe('url state, view options', () => {
  const defaults = { place: 'cluj-napoca', theme: 'civic' };
  it('reads two epochs side by side, and drops a malformed or equal pair', () => {
    const s = readState('?place=cluj-napoca&theme=civic&m=crestere&e=2010&split=2010,2020', defaults);
    expect(s.split).toEqual([2010, 2020]); expect(s.epoch).toBe(2010);
    expect(readState(writeState(s), defaults).split).toEqual([2010, 2020]);
    expect(readState('?place=cluj-napoca&split=2010', defaults).split).toBeUndefined();
    expect(readState('?place=cluj-napoca&split=2010,2010', defaults).split).toBeUndefined();
    expect(readState('?place=cluj-napoca&split=a,b', defaults).split).toBeUndefined();
  });
  it('round-trips photo, projection, sub-views, epoch and scroll mode', () => {
    const url = '?place=cluj-napoca&theme=noapte&m=hexagoane&p=1&proj=globe&v=hexagoane:trees&e=1990&mode=scroll';
    const s = readState(url, defaults);
    expect(s).toMatchObject({ photo: true, projection: 'globe', variant: { hexagoane: 'trees' }, epoch: 1990, mode: 'scroll' });
    const back = readState(writeState(s), defaults);
    expect(back).toMatchObject({ photo: true, projection: 'globe', variant: { hexagoane: 'trees' }, epoch: 1990, mode: 'scroll' });
  });
  it('ignores malformed values', () => {
    const s = readState('?place=cluj-napoca&e=abc&v=broken&proj=flat&mode=video', defaults);
    expect(s.epoch).toBeUndefined();
    expect(s.variant).toEqual({});
    expect(s.projection).toBeUndefined();
    expect(s.mode).toBeUndefined();
  });
  it('round-trips the series cards and the post format, ignoring unknown values', () => {
    const s = readState('?place=cluj-napoca&theme=noapte&card=title,number,zzz&fmt=4x5', { place: 'x', theme: 'y' });
    expect(s).toMatchObject({ cards: ['title', 'number'], format: '4x5' });
    expect(writeState(s)).toContain('card=title,number&fmt=4x5');
    expect(readState('?place=cluj-napoca&fmt=16x10', { place: 'x', theme: 'y' }).format).toBeUndefined();
  });
  it('round-trips the walking tour, the link its QR code carries', () => {
    const s = readState('?place=cluj-napoca&theme=noapte&walk=1', { place: 'x', theme: 'y' });
    expect(s.walk).toBe(true);
    expect(writeState(s)).toContain('walk=1');
    expect(readState('?place=cluj-napoca&walk=0', { place: 'x', theme: 'y' }).walk).toBeUndefined();
  });

  it('round-trips the screen instruments, a clean screen too (element 14)', () => {
    const s = readState('?place=cluj-napoca&theme=noapte&ui=legend,scale', { place: 'x', theme: 'y' });
    expect(s.ui).toEqual(['scale', 'legend']);
    expect(writeState(s)).toContain('ui=scale,legend');
    expect(readState('?place=cluj-napoca&ui=none', { place: 'x', theme: 'y' }).ui).toEqual([]);
    expect(readState('?place=cluj-napoca', { place: 'x', theme: 'y' }).ui).toBeUndefined();
  });

  it('round-trips plan mode', () => {
    const s = readState('?place=cluj-napoca&theme=noapte&plan=1', { place: 'x', theme: 'y' });
    expect(s.plan).toBe(true);
    expect(writeState(s)).toContain('plan=1');
    expect(readState('?place=cluj-napoca&plan=0', { place: 'x', theme: 'y' }).plan).toBeUndefined();
  });
});

// Still=1 (captures) vanished from the link after it was rewritten.
describe('the start keeps its switches in the link', () => {
  it('keeps still, nightclouds and halo with only=map and w', () => {
    const link = '?w=2026-11-01T11:00&only=map&still=1&nightclouds=1&halo=0';
    vi.stubGlobal('window', { location: { search: link, pathname: '/' } });
    const out = writeState(readState(link, { place: 'cluj-napoca', theme: 'civic' }));
    vi.unstubAllGlobals();
    const q = new URLSearchParams(out);
    expect(q.get('still')).toBe('1');
    expect(q.get('nightclouds')).toBe('1');
    expect(q.get('halo')).toBe('0');
    expect(q.get('only')).toBe('map');
    expect(q.get('w')).toBe('2026-11-01T11:00');
  });
});

// Caption=none (the clean YouTube clip) vanished when the link was rewritten, before the lazy export read it.
describe('the clip keeps its caption in the link', () => {
  it('keeps caption=none on a story link', () => {
    const link = '?place=manhattan&theme=noapte&story=01-copacii-manhattan&export=16x9&caption=none';
    vi.stubGlobal('window', { location: { search: link, pathname: '/' } });
    const out = writeState(readState(link, { place: 'cluj-napoca', theme: 'civic' }));
    vi.unstubAllGlobals();
    expect(new URLSearchParams(out).get('caption')).toBe('none');
  });
});

// An export's time range vanished the same way (clips.mjs --from=35 --to=39 rendered the whole TikTok cut).
describe('the export keeps its time range in the link', () => {
  it('keeps from and to on a cut link', () => {
    const link = '?place=cluj-napoca&theme=civic&story=01-copacii-cluj&cut=tiktok&from=35&to=39';
    vi.stubGlobal('window', { location: { search: link, pathname: '/' } });
    const out = new URLSearchParams(writeState(readState(link, { place: 'cluj-napoca', theme: 'civic' })));
    vi.unstubAllGlobals();
    expect([out.get('from'), out.get('to')]).toEqual(['35', '39']);
  });
});

// Play shows only what the clip will; `ui=full` keeps the full interface during a tour, and the link keeps it.
describe('ui=full', () => {
  const d = { place: 'cluj-napoca', theme: 'civic' };
  it('is read beside the screen instruments, which it leaves alone', () => {
    expect(readState('?place=cluj-napoca&ui=full', d).uiFull).toBe(true);
    expect(readState('?place=cluj-napoca&ui=full', d).ui).toBeUndefined();
    expect(readState('?place=cluj-napoca&ui=full,compass', d).ui).toEqual(['compass']);
    expect(readState('?place=cluj-napoca&ui=full,none', d).ui).toEqual([]);
    expect(readState('?place=cluj-napoca&ui=compass', d).uiFull).toBeUndefined();
  });
  it('stays in the link when it is rewritten, in a city and on the start', () => {
    expect(new URLSearchParams(writeState(readState('?tour=cluj-napoca&ui=full', d))).get('ui')).toBe('full');
    expect(new URLSearchParams(writeState(readState('?place=cluj-napoca&ui=full,compass', d))).get('ui')).toBe('full,compass');
    vi.stubGlobal('window', { location: { search: '?ui=full', pathname: '/' } });
    const out = writeState(readState('?ui=full', d));
    vi.unstubAllGlobals();
    expect(new URLSearchParams(out).get('ui')).toBe('full');
  });
});

describe("the start's moment", () => {
  it('reads w with or without a trailing Z, the same UTC minute', () => {
    expect(readState('?w=2026-11-01T21:00Z&only=map', defaults).when).toBe('2026-11-01T21:00');
    expect(readState('?w=2026-11-01T21:00&only=map', defaults).when).toBe('2026-11-01T21:00');
    expect(readState('?w=2026-11-01T21', defaults).when).toBeUndefined();
  });
});

// `userdata` and `data` vanished on the first rewrite, before the lazy "Your data" panel read the link to load.
describe('the link keeps your data switched on and the link to load', () => {
  it('keeps userdata=1 and data=<https link>', () => {
    const link = '?place=cluj-napoca&userdata=1&data=https%3A%2F%2Fexample.org%2Fa.csv';
    vi.stubGlobal('window', { location: { search: link, pathname: '/' } });
    const out = new URLSearchParams(writeState(readState(link, { place: 'cluj-napoca', theme: 'civic' })));
    vi.unstubAllGlobals();
    expect([out.get('userdata'), out.get('data')]).toEqual(['1', 'https://example.org/a.csv']);
  });
});

// A map sample shared by link (`s=g1.`) is not a story step; it stays until the gallery has read it.
describe('the link keeps a shared map sample', () => {
  it('keeps s=g1.<encoded> and still drops a step that is not one', () => {
    const link = '?place=cluj-napoca&f=galerie-mostre&s=g1.eyJ2IjoxfQ';
    vi.stubGlobal('window', { location: { search: link, pathname: '/' } });
    const state = readState(link, { place: 'cluj-napoca', theme: 'civic' });
    const out = new URLSearchParams(writeState(state));
    vi.unstubAllGlobals();
    expect(state.step).toBeUndefined();
    expect(out.get('s')).toBe('g1.eyJ2IjoxfQ');
  });
});
