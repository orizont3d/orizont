import { describe, expect, it } from 'vitest';
import { GLOBFP_DEFAULT, GLOBFP_FLAG, globfpOn, withoutGlobfpCredit } from './globfp-flag';
import { LICENCE_SWITCHES } from './licence-switches';
import { buildingStats, buildingsCredit } from '../../../../modules/_shared/buildings';
import { heightInfo } from './building-card';

describe('3D-GloBFP flag', () => {
  it('follows its licence switch: off while 3D-GloBFP is switched off, so no visitor sees its credit', () => {
    expect(GLOBFP_DEFAULT).toBe(LICENCE_SWITCHES.globfp);
    expect(LICENCE_SWITCHES.globfp).toBe(false);
    expect(GLOBFP_FLAG.enabled).toBe(false);
    expect(globfpOn('')).toBe(false);
  });
  it('with the default off: off without the flag; ?f=globfp turns it on, alone or in a list', () => {
    expect(globfpOn('', false)).toBe(false);
    expect(globfpOn('?f=cascada', false)).toBe(false);
    expect(globfpOn('?f=globfp', false)).toBe(true);
    expect(globfpOn('?f=acces,globfp', false)).toBe(true);
  });
  it('off: the place loses only the 3D-GloBFP credit; on, it keeps it', () => {
    const p = { id: 'x', credits: { osm: 1, '3d-globfp': 2 } };
    expect(withoutGlobfpCredit(p, false)).toEqual({ id: 'x', credits: { osm: 1 } });
    expect(withoutGlobfpCredit(p, true)).toBe(p);
    expect(withoutGlobfpCredit(p)).toEqual({ id: 'x', credits: { osm: 1 } }); // the default follows the switch, off
  });
  it('switched off (A-07): the place credits, the card and the height figures name no 3D-GloBFP', () => {
    const place = { sources: { buildings: { credit: 'overture' } }, credits: { 'urban-atlas-bbh': {}, '3d-globfp': {} } };
    expect(buildingsCredit(place)).toEqual(['overture', 'urban-atlas-bbh']);
    // switched off, a height from that step reads as having no named source
    expect(heightInfo({ h: 12, h_src: 'globfp' } as never, 'en').source).toBe('source not given');
    const labels = buildingStats([{ h_src: 'globfp' }, { h_src: 'ua' }] as never).map((s) => s.label.en);
    expect(labels.some((l) => l.includes('3D-GloBFP'))).toBe(false);
  });
});
