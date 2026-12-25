// L4 and L6: the start's credit in Romanian with its diacritics, the one-line credit of the start panel, the globe's
// sources on the about page; the clouds in the public build only as NASA's, credited while drawn.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { START_CREDITS, nasaCloudsDrawn, startCloudsOn, startCredit, startCreditClip, startCreditShort } from './start-credit';

const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');

describe('the start globe credit', () => {
  it('is written in Romanian with its diacritics', () => {
    expect(startCredit('ro')).toMatch(/^Pământul, ziua și noaptea: Solar System Scope/);
    expect(startCredit('ro')).not.toMatch(/Pamantul|ziua si noaptea/);
  });
  it('the posted clips\' end card keeps its text (frozen, note 15); only the page has the diacritics', () => {
    expect(startCreditClip('ro')).toMatch(/^Pamantul, ziua si noaptea: Solar System Scope/);
    expect(startCreditClip('en')).toBe(startCredit('en', false));
    for (const l of ['ro', 'en'] as const) expect(startCreditClip(l)).not.toMatch(/cloud|nor/i);
    expect(src('../ui/end-card-draw.ts')).toMatch(/startCreditClip\(lang\)/);
  });
  it('names the NASA clouds while they are the ones drawn, and no clouds otherwise, in either language', () => {
    expect(startCredit('en', true)).toMatch(/ The clouds: NASA Blue Marble\.$/);
    expect(startCredit('ro', true)).toMatch(/ Norii: NASA Blue Marble\.$/);
    for (const l of ['ro', 'en'] as const) expect(startCredit(l, false)).not.toMatch(/cloud|nor/i);
  });
  it('fits one line on the start panel and names the licence', () => {
    for (const l of ['ro', 'en'] as const) { expect(startCreditShort(l).length).toBeLessThanOrEqual(70); expect(startCreditShort(l)).toContain('CC BY 4.0'); }
  });
  it('lists the globe\'s sources on the about page, where the panel\'s "Sources" link leads', () => {
    expect(START_CREDITS.map((c) => c.license)).toEqual(['CC BY 4.0', 'NASA imagery, public', 'NASA imagery, public']);
    expect(src('../about/main.ts')).toMatch(/for \(const c of START_CREDITS\)/);
    expect(src('../ui/HomeStart.tsx')).toMatch(/about\.html\$\{lang === 'ro' \? '\?lang=ro' : ''\}#credits/);
  });
});

describe('the start globe clouds (L6)', () => {
  it('are drawn in a full build, and in the public build only as the NASA ones (never the unconfirmed file)', () => {
    expect(startCloudsOn(false, 'old')).toBe(true);
    expect(startCloudsOn(false, 'nasa')).toBe(true);
    expect(startCloudsOn(true, 'nasa')).toBe(true);
    expect(startCloudsOn(true, 'old')).toBe(false);
    expect(nasaCloudsDrawn('nasa', true)).toBe(true);
    expect(nasaCloudsDrawn('old', false)).toBe(false);
  });
  it('are mounted and loaded only behind startCloudsOn, in both globes', () => {
    expect(src('../../../../packages/story-scene/src/start/globe-start/scene/globe.ts')).toMatch(/export const globeCloudsOn = \(\) => startCloudsOn\(\);/);
    expect(src('../../../../packages/story-scene/src/start/globe-start/scene/globe-scene.ts')).toMatch(/globeCloudsOn\(\) \? loadTexture\(cloudsUrl\(\)\) : Promise\.resolve\(null\)/);
    expect(src('../three/space-layer.ts')).toMatch(/if \(startCloudsOn\(\)\) new THREE\.TextureLoader\(\)\.load\(`\$\{import\.meta\.env\.BASE_URL\}\$\{earthTexture\('clouds-start'\)\}`/);
  });
});
