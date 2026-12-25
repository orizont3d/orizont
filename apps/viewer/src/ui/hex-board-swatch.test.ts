import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { drawSwatch } from './clip-key';
import { BOARD_SHAPES, boardKeyItems, drawBoardSwatch, hexCorners, isBoardShape } from './hex-board-swatch';
import { HEX_BOARD, NO_DATA_COLOR, PIECE_COLORS } from '../core/hex-board';
import { CLASS_COLORS } from '../core/park-access';

/** A canvas stand-in that records the calls (no canvas in the test environment). */
function recorder() {
  const calls: string[] = [];
  const g = new Proxy({} as Record<string, unknown>, {
    get: (t, k: string) => (k in t ? t[k] : (...a: unknown[]) => { calls.push(`${k}(${a.length})`); }),
    set: (t, k: string, v) => { t[k] = v; calls.push(`${k}=${String(v)}`); return true; },
  });
  return { g: g as unknown as CanvasRenderingContext2D, calls };
}

describe('the hex board swatches', () => {
  it('draws a hexagon with six corners inside the swatch square', () => {
    const c = hexCorners(10, 10, 4.8);
    expect(c).toHaveLength(6);
    for (const [x, y] of c) { expect(x).toBeGreaterThanOrEqual(5); expect(x).toBeLessThanOrEqual(15); expect(y).toBeGreaterThanOrEqual(5); expect(y).toBeLessThanOrEqual(15); }
  });
  it('draws every board shape, balanced save / restore, in the color given', () => {
    for (const shape of BOARD_SHAPES) {
      const { g, calls } = recorder();
      drawBoardSwatch(g, shape, '#0072B2', 0, 0, 20, 1, '#111111');
      expect(calls.filter((x) => x.startsWith('save(')).length).toBe(calls.filter((x) => x.startsWith('restore(')).length);
      expect(calls.some((x) => x.includes('#0072B2'))).toBe(true);
    }
    expect(isBoardShape('hex') && !isBoardShape('dot')).toBe(true);
  });
  it('gives the key rows of the board in the legend order: three classes, no residents, the height, the two symbols', () => {
    const items = boardKeyItems(HEX_BOARD);
    expect(items.map((i) => i.shape)).toEqual(['hex', 'hex', 'hex', 'hex-hatch', 'prism', 'tree', 'house']);
    expect(items.map((i) => i.color)).toEqual([CLASS_COLORS[2], CLASS_COLORS[1], CLASS_COLORS[0], NO_DATA_COLOR, HEX_BOARD.sideColor, PIECE_COLORS.tree, PIECE_COLORS.house]);
  });
  it('the clip key draws a board shape as the board swatch draws it', () => {
    for (const shape of BOARD_SHAPES) {
      const a = recorder(), b = recorder();
      drawSwatch(a.g, shape, '#0072B2', 0, 0, 20, 1, '#111111');
      drawBoardSwatch(b.g, shape, '#0072B2', 0, 0, 20, 1, '#111111');
      expect(a.calls).toEqual(b.calls);
    }
  });
  it('the story schema accepts every board shape on a key row', () => {
    const schema = readFileSync(new URL('../../../../schemas/story.schema.json', import.meta.url), 'utf8');
    const m = schema.match(/"shape": \{\s*"enum": \[([^\]]*)\]/);
    const shapes = JSON.parse(`[${m?.[1] ?? ''}]`) as string[];
    for (const shape of BOARD_SHAPES) expect(shapes).toContain(shape);
  });
});
