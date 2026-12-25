import { afterEach, describe, expect, it, vi } from 'vitest';
import { boardTable } from '../core/hex-board';
import type { Place, Theme } from '../core/types';
import { HEX_BOARD_LAYER, hexBoardGlb, hexBoardStats, setHexBoard } from './hex-board';

const fakeMap = () => {
  const added: string[] = [];
  return { added, getLayer: () => undefined, getLayoutProperty: () => 'visible', setLayoutProperty: () => undefined, removeLayer: () => undefined, addLayer: (l: { id: string }) => { added.push(l.id); }, getStyle: () => ({}), triggerRepaint: () => undefined };
};
const place = { id: 'cluj-napoca', sources: { play: { kind: 'pmtiles', url: 'data/cluj-napoca/play.pmtiles' } } } as unknown as Place;
const theme = (enabled: boolean) => ({ fx: { hexBoard: { enabled } } }) as unknown as Theme;

afterEach(() => { vi.unstubAllGlobals(); });

describe('the hex board mounts only with the flag and the step\'s fx', () => {
  it('fx on, no flag: nothing fetched, nothing added, no table', async () => {
    const fetched = vi.fn(() => { throw new Error('no network in tests'); });
    vi.stubGlobal('fetch', fetched);
    vi.stubGlobal('location', { search: '?story=20-hexagoane-cluj' });
    const m = fakeMap();
    await setHexBoard(m as never, place, theme(true));
    expect(fetched).not.toHaveBeenCalled();
    expect(m.added).toEqual([]);
    expect(hexBoardStats(m as never)).toBeNull();
    expect(await hexBoardGlb(m as never)).toBeNull();
    expect(boardTable()).toBeNull();
  });
  it('flag on, fx off: nothing fetched, nothing added', async () => {
    const fetched = vi.fn(() => { throw new Error('no network in tests'); });
    vi.stubGlobal('fetch', fetched);
    vi.stubGlobal('location', { search: '?f=zi20-tabla' });
    const m = fakeMap();
    await setHexBoard(m as never, place, theme(false));
    expect(fetched).not.toHaveBeenCalled();
    expect(m.added).toEqual([]);
  });
  it('the layer id is the one the wiring looks for', () => {
    expect(HEX_BOARD_LAYER).toBe('three:hex-board');
  });
});
