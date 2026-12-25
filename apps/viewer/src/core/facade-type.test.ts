import { describe, expect, it } from 'vitest';
import { BLOCK, facadeType, HOUSE, PAVILION, TOWER } from './facade-type';

describe('facades by building type', () => {
  it('a tall building is a tower, whatever its tag', () => {
    expect(facadeType({ kind: 'apartments' }, 60)).toBe(TOWER);
    expect(facadeType({ levels: 16 }, 40)).toBe(TOWER);
  });
  it('a low shop is a pavilion, a house a house, an old building a house', () => {
    expect(facadeType({ kind: 'retail' }, 6)).toBe(PAVILION);
    expect(facadeType({ kind: 'house' }, 8)).toBe(HOUSE);
    expect(facadeType({ historic: 1 }, 14)).toBe(HOUSE);
    expect(facadeType({ year: 1890 }, 18)).toBe(HOUSE);
  });
  it('flats and anything tall enough are a block; a low untagged shed stays generic', () => {
    expect(facadeType({ kind: 'apartments' }, 30)).toBe(BLOCK);
    expect(facadeType({}, 12)).toBe(BLOCK);
    expect(facadeType({}, 5)).toBe(0);
    expect(facadeType({ kind: 'retail' }, 20)).toBe(BLOCK);
  });
});
