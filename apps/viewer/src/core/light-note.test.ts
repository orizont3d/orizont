import { describe, expect, it } from 'vitest';
import { compassWord, lightNote } from './light-note';

describe('the light in words', () => {
  it('names the compass sector', () => {
    expect(compassWord(0, 'ro')).toBe('N');
    expect(compassWord(214, 'ro')).toBe('SV');
    expect(compassWord(214, 'en')).toBe('SW');
    expect(compassWord(359, 'en')).toBe('N');
    expect(compassWord(-90, 'en')).toBe('W');
  });
  it('says the sun above or below the horizon', () => {
    expect(lightNote(23.4, 214.2, 'ro').sun).toBe('Soarele la 23° deasupra orizontului, azimut 214° (SV).');
    expect(lightNote(-12.2, 300, 'en').sun).toBe('The sun 12° below the horizon, azimuth 300° (NW).');
  });
  it('by day the light follows the sun, at night it is the fixed one', () => {
    expect(lightNote(30, 180, 'en').light).toBe("The map's light follows the hour's real sun.");
    expect(lightNote(30, 180, 'en', { overcast: true }).light).toContain('overcast');
    expect(lightNote(-5, 300, 'ro').light).toBe('Lumina fixă a hărții noaptea: orașul și luna, dinspre sud-vest (210°), la 35° deasupra; relieful, dinspre nord-vest.');
    expect(lightNote(-5, 300, 'en', { multiRelief: true }).light).not.toContain('relief');
  });
  it('keeps the fixed numbers in step with the map', async () => {
    const atm = await import('node:fs').then((fs) => fs.readFileSync(new URL('../map/atmosphere.ts', import.meta.url), 'utf8'));
    expect(atm).toContain('position: [1.3, 210, 55]');
    const relief = await import('node:fs').then((fs) => fs.readFileSync(new URL('../map/terrain-look.ts', import.meta.url), 'utf8'));
    expect(relief).toContain(': 315;');
  });
});
