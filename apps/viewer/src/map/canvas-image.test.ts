import { afterEach, describe, expect, it, vi } from 'vitest';
import { canvasImage } from './canvas-image';

describe('canvasImage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('copies the canvas when the frame changed, keeps the last one when it did not', () => {
    let frame = 0;
    const ctx = { getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(++frame) }) };
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
    let changed = true;
    const img = canvasImage(2, () => changed);
    expect(img.width).toBe(2);
    expect(img.render()).toBe(true);
    expect(img.data[0]).toBe(1);
    changed = false;
    expect(img.render()).toBe(false);
    expect(img.data[0]).toBe(1);
  });
});
