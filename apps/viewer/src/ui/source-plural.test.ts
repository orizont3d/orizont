import { afterEach, describe, expect, it } from 'vitest';
import { fitSourceLine, setSourcePlural } from './clip-layout';

const w = (t: string) => t.length * 7;
describe('the source line label', () => {
  afterEach(() => setSourcePlural(false));
  it('plural with more than one source, singular with one', () => {
    setSourcePlural(true);
    expect(fitSourceLine('Source', 'OpenStreetMap; Natural Earth', 2000, w)).toBe('Sources: OpenStreetMap; Natural Earth');
    expect(fitSourceLine('Sursa', 'OpenStreetMap; Natural Earth', 2000, w)).toBe('Surse: OpenStreetMap; Natural Earth');
    expect(fitSourceLine('Source', 'OpenStreetMap', 2000, w)).toBe('Source: OpenStreetMap');
  });
  it('the posted days keep the label they were published with', () => {
    expect(fitSourceLine('Source', 'OpenStreetMap; Natural Earth', 2000, w)).toBe('Source: OpenStreetMap; Natural Earth');
  });
});
