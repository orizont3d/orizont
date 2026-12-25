import { describe, expect, it } from 'vitest';
import type { Map as MLMap } from 'maplibre-gl';
import type { OdModule } from '../core/module';
import { loadingStatus } from './view-queries';

const mod = (id: string, source: string) => ({ id, requires: [source] }) as unknown as OdModule;

describe('loadingStatus', () => {
  it('per module, its first source: queued, loading or ready', () => {
    const m = { getSource: (k: string) => (k === 'cluj/a' || k === 'cluj/b' ? {} : undefined), isSourceLoaded: (k: string) => k === 'cluj/a' };
    expect(loadingStatus(m as unknown as MLMap, 'cluj', [mod('x', 'a'), mod('y', 'b'), mod('z', 'c')])).toEqual({ a: 'ready', b: 'loading', c: 'queued' });
  });
});
