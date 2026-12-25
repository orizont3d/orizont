// The README's example story: the JSON block of the README is the one checked here (schema, place, theme, modules, camera
// inside the place), and the commands the README gives are scripts of the package. The README cannot drift from the code.
import { existsSync, readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020';
import { describe, expect, it } from 'vitest';

const root = new URL('../../../../', import.meta.url);
const read = (f: string) => readFileSync(new URL(f, root), 'utf8');
const readme = read('README.md');
const example = JSON.parse(/```json\n([\s\S]*?)\n```/.exec(readme)![1]);

describe('the example story of the README', () => {
  it('is valid against the story schema', () => {
    const validate = new Ajv2020({ allErrors: true, strict: false }).compile(JSON.parse(read('schemas/story.schema.json')));
    expect(validate(example), JSON.stringify(validate.errors)).toBe(true);
  });
  it('plays on a place and a theme that ship, with texts in both languages and a camera inside the place', () => {
    const place = JSON.parse(read(`places/${example.place}/place.json`));
    expect(existsSync(new URL(`themes/${example.theme}/theme.json`, root))).toBe(true);
    for (const m of example.modules) expect(existsSync(new URL(`modules/${m}/index.ts`, root)), m).toBe(true);
    const [w, s, e, n] = place.bbox;
    for (const step of example.steps) {
      const [lng, lat, zoom, bearing, pitch] = step.cam;
      expect(lng >= w && lng <= e && lat >= s && lat <= n, `camera ${step.cam}`).toBe(true);
      expect(zoom).toBeGreaterThan(0); expect(Math.abs(bearing)).toBeLessThanOrEqual(360); expect(pitch).toBeGreaterThanOrEqual(0); expect(pitch).toBeLessThanOrEqual(85);
      expect(step.duration).toBeGreaterThan(0);
      expect(step.text.en.length).toBeGreaterThan(0); expect(step.text.ro.length).toBeGreaterThan(0);
    }
  });
  it('needs no data: no module is listed, so no layer file is read', () => {
    expect(example.modules).toEqual([]);
  });
  it('has the id the README opens by link and the file name the README saves it as', () => {
    expect(readme).toContain(`stories/${example.id}.json`);
    expect(readme).toContain(`story=${example.id}`);
  });
});

describe('the commands of the README', () => {
  it('are scripts of the app package, run from apps/viewer', () => {
    const scripts = JSON.parse(read('apps/viewer/package.json')).scripts as Record<string, string>;
    for (const name of ['dev', 'build', 'test', 'lint', 'licenses']) expect(scripts[name], name).toBeTruthy();
    expect(readme).toMatch(/cd orizont\/apps\/viewer\nnpm ci\nnpm run dev/);
  });
});
