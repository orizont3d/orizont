// The joy plot: the grid from north to south, rows stacked down the frame, the highest point lifted by scale.
import { describe, expect, it } from 'vitest';
import { joyLines, rowColor, sampleGrid } from './joy';

describe('joy', () => {
  it('samples the box from the north row to the south one, west to east', () => {
    const g = sampleGrid((lng, lat) => lng * 10 + lat, [0, 0, 1, 1], 2, 3);
    expect(g).toEqual([[1, 6, 11], [0, 5, 10]]);
  });
  it('stacks the rows down the frame and lifts the highest point by scale spacings', () => {
    const lines = joyLines([[0, 100], [0, 0]], 100, 50, 4)!;
    const spacing = 50 / (1 + 4);
    expect(lines[0].base).toBeCloseTo(4 * spacing);
    expect(lines[1].base).toBeCloseTo(5 * spacing);
    expect(lines[0].pts[0]).toEqual([0, lines[0].base]);
    expect(lines[0].pts[1][1]).toBeCloseTo(0); // the peak reaches the top
    expect(lines[0].pts[1][0]).toBe(100);
  });
  it('puts missing samples on the baseline and gives null without any height', () => {
    const lines = joyLines([[null, 10], [5, null]], 10, 10, 2)!;
    expect(lines[0].pts[0][1]).toBe(lines[0].base);
    expect(lines[1].pts[1][1]).toBe(lines[1].base);
    expect(joyLines([[null]], 10, 10, 2)).toBeNull();
  });
  it('colours the rows from the back to the front of the ramp', () => {
    expect(rowColor(0, 10, '', '#111')).toBe('#111');
    expect(rowColor(0, 10, '#a, #b', '#111')).toBe('#a');
    expect(rowColor(9, 10, '#a, #b', '#111')).toBe('#b');
  });
});

describe('the relief poster by height', () => {
  it('colours a height on the ramp, the ink without one', async () => {
    const { heightColor } = await import('./joy');
    expect(heightColor(0, 0, 100, '#000,#888,#fff', '#123')).toBe('#000');
    expect(heightColor(100, 0, 100, '#000,#888,#fff', '#123')).toBe('#fff');
    expect(heightColor(50, 0, 100, '', '#123')).toBe('#123');
  });

  it('reads a row as a table from west to east', async () => {
    const { rowTable } = await import('./joy');
    const t = rowTable([100, null, 300, 400, 500], 10, 3);
    expect(t).toEqual([{ km: 0, m: 100 }, { km: 5, m: 300 }, { km: 10, m: 500 }]);
  });
});
