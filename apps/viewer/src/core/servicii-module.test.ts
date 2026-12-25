import { describe, expect, it } from 'vitest';
import servicii from '../../../../modules/servicii/index';
import type { Row } from './module';

describe('the services composition', () => {
  it('sums each kind inside the clusters, not the cluster first point kind', () => {
    const rows: Row[] = [
      { id: 'c/1', name: null, group: 'food', n: 10, food: 1, market: 0, shop: 8, health: 1, education: 0, culture: 0, sport: 0, public: 0 },
      { id: 'p', name: 'Posta', group: 'public', n: 1, food: 0, market: 0, shop: 0, health: 0, education: 0, culture: 0, sport: 0, public: 1 },
    ];
    const d = servicii.distribution!(rows, {} as never, 'en');
    expect(d.map((x) => [x.label, x.value])).toEqual([['Food and drink', 1], ['Shops', 8], ['Health', 1], ['Public services', 1]]);
    expect(servicii.stats!(rows)[1].value).toBe('Shops');
  });
});
