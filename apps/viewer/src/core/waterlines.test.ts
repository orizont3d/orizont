import { describe, expect, it } from 'vitest';
import { WATERLINES, WATERLINE_BANDS, waterlineLayers } from './waterlines';
import { fxOf } from './fx';

describe('waterlining', () => {
  it('is off by default', () => {
    expect(fxOf(undefined).water.lines.enabled).toBe(false);
  });

  it('has one layer per band, the bands covering every zoom from 10 without gaps', () => {
    const layers = waterlineLayers(WATERLINES, 'p/waterlines', '#123456');
    expect(layers.map((l) => l.id)).toEqual(['fx:waterlines-0', 'fx:waterlines-1', 'fx:waterlines-2']);
    for (let i = 1; i < WATERLINE_BANDS.length; i++) expect(WATERLINE_BANDS[i][1]).toBe(WATERLINE_BANDS[i - 1][2]);
    expect(layers.every((l) => l.paint['line-color'] === '#123456')).toBe(true);
  });

  it('fades each line out from the shore, never to nothing', () => {
    const op = waterlineLayers({ ...WATERLINES, opacity: 0.6, fade: 0.1 }, 's', '#000')[0].paint['line-opacity'];
    expect(op).toEqual(['max', 0.05, ['-', 0.6, ['*', 0.1, ['get', 'k']]]]);
  });
});
