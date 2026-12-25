import { describe, expect, it } from 'vitest';
import { coreLang, defaultTheme, initialCoreState, placeCamera, stepCamera, storiesOfPlace } from './core-entry';
import type { OdModule } from './module';
import type { Place } from './types';

const place = (id: string, extra: Partial<Place> = {}) => ({ id, type: 'comuna', center: [1, 2], camera: { zoom: 12, pitch: 50, bearing: 10 }, sources: { a: {}, b: {} }, modules: ['m1', 'm2'], credits: {}, ...extra }) as unknown as Place;
const mod = (id: string, requires: string[]) => ({ id, requires, credits: () => [], appliesTo: ['comuna'], title: { ro: id, en: id } }) as unknown as OdModule;
const places = { x: place('x'), y: place('y', { visible: false }) };
const all = { m1: mod('m1', ['a']), m2: mod('m2', ['b']), m3: mod('m3', ['missing']) };

describe('the Core entry state', () => {
  it('prefers civic, else the first theme', () => {
    expect(defaultTheme(['noapte', 'civic'])).toBe('civic');
    expect(defaultTheme(['noapte'])).toBe('noapte');
  });
  it('the first state: the first visible place, the default theme, the place opening layer', () => {
    const s = initialCoreState('', places, ['y', 'x'], ['civic'], all);
    expect(s.place).toBe('x');
    expect(s.theme).toBe('civic');
    expect(s.modules.length).toBe(1);
  });
  it('keeps the layers of the link that the place offers, drops the others, and a place that does not exist falls back', () => {
    const s = initialCoreState('?place=nope&theme=nope&m=m2,m3', places, ['x'], ['civic'], all);
    expect(s.place).toBe('x');
    expect(s.theme).toBe('civic');
    expect(s.modules).toEqual(['m2']);
  });
  it('the place camera and a step camera', () => {
    expect(placeCamera(places.x)).toEqual({ lng: 1, lat: 2, zoom: 12, pitch: 50, bearing: 10 });
    expect(stepCamera([3, 4, 13, 20, 60])).toEqual({ lng: 3, lat: 4, zoom: 13, bearing: 20, pitch: 60 });
  });
  it('the stories of a place and the language', () => {
    expect(storiesOfPlace([{ id: 'a', place: 'x' }, { id: 'b', place: 'y' }] as never, 'x').map((s) => s.id)).toEqual(['a']);
    expect(coreLang({}, 'ro-RO')).toBe('ro');
    expect(coreLang({}, 'de')).toBe('en');
    expect(coreLang({ lang: 'en' }, 'ro')).toBe('en');
  });
});
