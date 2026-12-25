// The app lays the same modules on the hero roof as the pipeline counted.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { heroRoofOf, layoutRoof } from './solar-panels';

const file = new URL('../../../../data/cluj-napoca/hero-roof.geojson', import.meta.url);
describe.skipIf(!existsSync(file))('the hero roof: the app and the pipeline agree', () => {
  it('the same count of modules, laid in the prudent fields; a terrace with trees on the north', () => {
    const roof = heroRoofOf(JSON.parse(readFileSync(file, 'utf8')))!;
    expect(roof.fields?.length).toBeGreaterThan(0);
    expect(layoutRoof(roof).modules.length).toBe(roof.modules);
    expect(roof.terrace?.length).toBeGreaterThan(0);
    expect(roof.trees?.length).toBeGreaterThan(0);
  });
});

describe.skipIf(!existsSync(file))('the parapet on the hero roof only', () => {
  it('rings along its edges, 0.9 m high', () => {
    const roof = heroRoofOf(JSON.parse(readFileSync(file, 'utf8')))!;
    expect(roof.parapet?.length).toBeGreaterThan(0);
    expect(roof.parapetH).toBe(0.9);
  });
});

describe.skipIf(!existsSync(file))('"south" on the story means the roof\'s own facing', () => {
  it('the drawn layout is turned to the facing the pipeline wrote (154.3, SSE)', async () => {
    const { lookLayout, SOLAR_PANELS } = await import('./solar-panels');
    const fc = JSON.parse(readFileSync(file, 'utf8')), p = fc.features[0].properties;
    const lay = layoutRoof(heroRoofOf(fc)!, lookLayout(SOLAR_PANELS));
    expect(lay.rotation).toBeCloseTo(p.rotation_deg, 6);
    expect(180 + lay.rotation!).toBeCloseTo(p.facing_azimuth, 1);
  });
});
