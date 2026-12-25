import { describe, expect, it } from 'vitest';
import { openingModule, type OdModule } from './module';

describe('the layer a picked place opens with', () => {
  const m = (id: string) => ({ id }) as OdModule;
  it('opens on the buildings in 3D when offered, whatever the order of the list', () => {
    expect(openingModule([m('geologie'), m('cladiri-3d'), m('copaci')])).toEqual(['cladiri-3d']);
  });
  it('else the first offered, or nothing', () => {
    expect(openingModule([m('relief'), m('ape')])).toEqual(['relief']);
    expect(openingModule([])).toEqual([]);
  });
});
