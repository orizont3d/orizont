// The "Realism, New York facades" themes: realism-detail with the facade look after
// slop-newyork (MIT) switched on, his window, his canyon occlusion, his skies and his three camera looks.
import { describe, expect, it } from 'vitest';
import { resolveTheme, themeAsShown } from './config';
import { fxOf, windowRect } from './fx';
import { filmGradeOf } from './film-grade';
import { GRADE, LUTS } from './grade';
import { FACADE_STYLES } from './facade-shader';

describe('the themes (themes/realism-facades and its night)', () => {
  it('sit over the detail themes, switch the look on and set his window, his canyon occlusion and his sky', () => {
    const t = resolveTheme('realism-facades'), fx = fxOf(t);
    expect(t.extends).toBe('realism-detail');
    expect(t.mode).toBe('light');
    expect(fx.realFacade.enabled).toBe(true);
    expect(fx.extrusion.shader).toBe(true);
    expect(fx.facadeShader).toMatchObject({ enabled: true, colour: 1, beltEvery: 6, ac: 0.12, towers: 0 });
    expect(windowRect(fx.windows).map((v) => +v.toFixed(3))).toEqual([0.25, 0.75, 0.21, 0.79]);
    expect(fx.windows.spacing).toBe(FACADE_STYLES[0].bay); expect(fx.windows.storey).toBe(FACADE_STYLES[0].storey);
    expect(fx.realFacade.ao).toBeCloseTo(1 - 0.44, 6); expect(fx.realFacade.aoHeight).toBe(68);
    expect(fx.realFacade.plinth).toBe(0); expect(fx.realFacade.cornice).toBe(0); expect(fx.realFacade.groundFloor).toBe(0);
    expect(fx.buildingDetail.enabled).toBe(true);
    expect(fx.buildingDetail.palette).toBe('real'); // tagged colours only: the styles colour the rest
    expect(fx.roofs.enabled).toBe(true);            // the roofs' shapes stay the data's
    expect(fx.light.hemiGround).toBe('#b89678');
    expect(t.sky?.day).toEqual({ sky: '#225ea8', horizon: '#c8dff5', fog: '#c6dcf2' });
    expect(fx.grade.lut).toBe('film-day');
    const n = resolveTheme('realism-facades-noapte'), nfx = fxOf(n);
    expect(n.extends).toBe('realism-detail-noapte');
    expect(n.mode).toBe('dark');
    expect(nfx.facadeShader.enabled).toBe(true);
    expect(nfx.grade.lut).toBe('film-night');
    expect(n.sky?.night).toEqual({ sky: '#060c1a', horizon: '#182640', fog: '#0c1424' });
  });
  it('the golden preset carries his golden hour: sky, hemisphere, look', () => {
    const g = themeAsShown('realism-facades', 'golden'), fx = fxOf(g);
    expect(g.sky?.golden).toEqual({ sky: '#2c568c', horizon: '#ebd1b5', fog: '#dcc5ae' });
    expect(fx.light.hemiSky).toBe('#9abbe6'); expect(fx.light.hemiGround).toBe('#c88a62');
    expect(fx.grade.lut).toBe('film-golden'); expect(fx.grade.exposure).toBe(1.04);
    expect(fx.facadeShader.enabled).toBe(true);
  });
  it('his three camera looks: the contrast and the split tone of his chain, a CSS recipe each for the live map', () => {
    for (const [lut, contrast] of [['film-day', 1.10], ['film-golden', 1.12], ['film-night', 1.08]] as const) {
      const f = filmGradeOf({ ...GRADE, lut });
      expect(f.contrast).toBe(contrast);
      expect(f.shadow).toEqual([0.965, 1.005, 1.045]); expect(f.highlight).toEqual([1.035, 1.005, 0.965]);
      expect(LUTS[lut]).toContain(`contrast(${contrast.toFixed(2)})`);
    }
    expect(filmGradeOf({ ...GRADE, lut: 'film-golden', exposure: 1.04, warmth: 0.56 }).wb.map((v) => +v.toFixed(3))).toEqual([1.045, 1, 0.955]);
  });
});
