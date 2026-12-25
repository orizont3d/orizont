// P5: the generator's flag is off for every visitor; only `?f=generator` turns it on, and only then is `gen=` read.
import { describe, expect, it } from 'vitest';
import { GENERATOR_FLAG, genAsked, generatorOn, genPubAsked, genThemeAsked, readGeneratorFlag, rewriteAsked } from './generator-flag';

describe('generator flag (P5)', () => {
  it('is off in main: off by default, off without the flag', () => {
    expect(GENERATOR_FLAG.enabled).toBe(false);
    expect(GENERATOR_FLAG.seed).toBeNull();
    for (const q of ['', '?gen=7', '?f=drapare&gen=7', '?f=generatorx&gen=7']) expect(generatorOn(q), q).toBe(false);
    readGeneratorFlag('?gen=7&place=manhattan&rescriere=14-borges-cluj');
    expect(GENERATOR_FLAG).toEqual({ enabled: false, seed: null, place: 'cluj-napoca', rewrite: null, pub: false, theme: null });
  });
  it('the flag alone or in a list turns it on, with the seed and the place asked', () => {
    for (const q of ['?f=generator', '?f=drapare,generator', '?f=a&f=generator']) expect(generatorOn(q), q).toBe(true);
    readGeneratorFlag('?f=generator&gen=12&place=manhattan');
    expect(GENERATOR_FLAG).toEqual({ enabled: true, seed: 12, place: 'manhattan', rewrite: null, pub: false, theme: null });
    readGeneratorFlag('');
    expect(GENERATOR_FLAG.enabled).toBe(false);
  });
  it('a seed is an integer from 1; any other place is Cluj-Napoca', () => {
    for (const g of ['0', '-3', '1.5', 'x', '', '99999999999']) expect(genAsked(`?gen=${g}`).seed, g).toBeNull();
    expect(genAsked('?gen=3&place=paris')).toEqual({ seed: 3, place: 'cluj-napoca' });
  });
  it('the rewrite pilot: rescriere=<published id> only with the flag, a story id only', () => {
    readGeneratorFlag('?f=generator&gen=1&rescriere=14-borges-cluj');
    expect(GENERATOR_FLAG).toEqual({ enabled: true, seed: 1, place: 'cluj-napoca', rewrite: '14-borges-cluj', pub: false, theme: null });
    for (const r of ['', 'x', '14-Borges', '../stories/x', '1-a']) expect(rewriteAsked(`?rescriere=${r}`), r).toBeNull();
    readGeneratorFlag('?rescriere=14-borges-cluj&gen=1');
    expect(GENERATOR_FLAG.rewrite).toBeNull();
  });
  it('genpub=1: only the public modules, only with the flag', () => {
    readGeneratorFlag('?f=generator&gen=4&place=manhattan&genpub=1');
    expect(GENERATOR_FLAG).toEqual({ enabled: true, seed: 4, place: 'manhattan', rewrite: null, pub: true, theme: null });
    for (const v of ['', '0', 'true', '2']) expect(genPubAsked(`?genpub=${v}`), v).toBe(false);
    readGeneratorFlag('?gen=4&genpub=1');
    expect(GENERATOR_FLAG.pub).toBe(false);
    readGeneratorFlag('');
  });
  it('gentheme=: the story in a named theme, only with the flag', () => {
    readGeneratorFlag('?f=generator&gen=6&place=manhattan&genpub=1&gentheme=macheta-cerneala');
    expect(GENERATOR_FLAG).toEqual({ enabled: true, seed: 6, place: 'manhattan', rewrite: null, pub: true, theme: 'macheta-cerneala' });
    for (const v of ['', 'Macheta', '../x', 'a b', '-x']) expect(genThemeAsked(`?gentheme=${encodeURIComponent(v)}`), v).toBeNull();
    readGeneratorFlag('?gen=6&gentheme=macheta-cerneala');
    expect(GENERATOR_FLAG.theme).toBeNull();
    readGeneratorFlag('');
  });
});
