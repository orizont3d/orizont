import { describe, expect, it } from 'vitest';
import { titlePlacement, titleText } from './scene-title';

describe('the title in the scene', () => {
  it('uses the look text or the place name, in capitals with Romanian letters kept', () => {
    expect(titleText({ text: '' }, 'Cluj-Napoca')).toBe('CLUJ-NAPOCA');
    expect(titleText({ text: ' Floresti ' }, 'x')).toBe('FLORESTI');
    expect(titleText({ text: 'Mănăștur' }, 'x')).toBe('MĂNĂȘTUR');
  });

  it('stands beyond the centre along the bearing, facing the camera', () => {
    const north = titlePlacement(0, 600);
    expect(north.x).toBeCloseTo(0); expect(north.y).toBeCloseTo(600); expect(north.rot).toBeCloseTo(0);
    const east = titlePlacement(90, 600);
    expect(east.x).toBeCloseTo(600); expect(east.y).toBeCloseTo(0); expect(east.rot).toBeCloseTo(-Math.PI / 2);
  });
});
