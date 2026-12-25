import { describe, expect, it } from 'vitest';
import { inFlowerNow } from './petals-drift-layer';

// `onlyMonths` keeps a tree recorded without months ("always") from flowering outside them; without it, the old rule
// holds
describe('petals: onlyMonths', () => {
  const always = [{ lng: 23.59, lat: 46.77, months: [] as number[] }], may = [{ lng: 23.6, lat: 46.77, months: [5] }];
  it('January: none with onlyMonths [3, 4, 5], the always-tree without', () => {
    expect(inFlowerNow(always, 1, [3, 4, 5])).toHaveLength(0);
    expect(inFlowerNow(always, 1)).toHaveLength(1);
  });
  it('April: the always-tree flowers, a May tree does not', () => {
    expect(inFlowerNow([...always, ...may], 4, [3, 4, 5])).toHaveLength(1);
    expect(inFlowerNow([...always, ...may], 5, [3, 4, 5])).toHaveLength(2);
  });
});
