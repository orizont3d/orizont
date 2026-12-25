import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ModeSwitch } from './ModeSwitch';
import { LiteNotice } from './LiteNotice';
import type { LiteReason } from '../core/lite-mode';
import { readState, writeState } from '../core/url-state';

const CHROME = 'Mozilla/5.0 (Linux; Android 13; Pixel 6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
const DESKTOP = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const noop = () => {};

describe('ModeSwitch', () => {
  it('is a switch with a fixed name, its state in aria-checked and in words', () => {
    const on = renderToStaticMarkup(createElement(ModeSwitch, { lite: false, lang: 'en', onMode: noop }));
    expect(on).toContain('role="switch"');
    expect(on).toContain('aria-checked="true"');
    expect(on).toContain('type="button"');
    expect(on).toContain('>3D map<');
    expect(on).toContain('>3D<');
    const off = renderToStaticMarkup(createElement(ModeSwitch, { lite: true, lang: 'en', onMode: noop }));
    expect(off).toContain('aria-checked="false"');
    expect(off).toContain('>3D map<');
    expect(off).toContain('>2D<');
  });
  it('in Romanian, with diacritics', () => {
    const ro = renderToStaticMarkup(createElement(ModeSwitch, { lite: true, lang: 'ro', onMode: noop }));
    expect(ro).toContain('>Hartă 3D<');
    expect(ro).toContain('title="Treci la harta 3D"');
    expect(renderToStaticMarkup(createElement(ModeSwitch, { lite: false, lang: 'ro', onMode: noop }))).toContain('title="Treci la harta 2D, mai ușoară"');
  });
});

describe('LiteNotice in 2D', () => {
  const device = (lite: LiteReason | null) => ({ inApp: null, android: true, lite });
  it('says it honestly on a phone, with the reason and the switch', () => {
    const ro = renderToStaticMarkup(createElement(LiteNotice, { device: device('low-memory'), lang: 'ro', href: 'https://x.org/', userAgent: CHROME, onMode: noop }));
    expect(ro).toContain('Pe acest telefon harta rulează în 2D, varianta mai ușoară.');
    expect(ro).toContain('Dispozitivul are puțină memorie.');
    expect(ro).toContain('role="switch"');
    expect(ro).toContain('aria-checked="false"');
    expect(ro).toContain('role="status"');
    const en = renderToStaticMarkup(createElement(LiteNotice, { device: device('slow-frames'), lang: 'en', href: 'https://x.org/', userAgent: CHROME, onMode: noop }));
    expect(en).toContain('On this phone the map runs in 2D, the lighter version.');
    expect(en).toContain('The 3D map ran too slowly here.');
  });
  it('a desktop is a device, not a phone', () => {
    expect(renderToStaticMarkup(createElement(LiteNotice, { device: device('software-gpu'), lang: 'ro', href: 'https://x.org/', userAgent: DESKTOP, onMode: noop }))).toContain('Pe acest dispozitiv harta rulează în 2D, varianta mai ușoară.');
  });
  it('the link and the choice are said as what they are; without WebGL there is no switch', () => {
    const link = renderToStaticMarkup(createElement(LiteNotice, { device: device('link'), lang: 'en', href: 'https://x.org/', userAgent: CHROME, onMode: noop }));
    expect(link).toContain('The link asked for the 2D version.');
    expect(link).not.toContain('On this phone');
    const none = renderToStaticMarkup(createElement(LiteNotice, { device: device('no-webgl'), lang: 'en', href: 'https://x.org/', userAgent: CHROME, onMode: noop }));
    expect(none).not.toContain('role="switch"');
  });
  it('every reason has its sentence in both languages', () => {
    const reasons: LiteReason[] = ['no-webgl', 'low-memory', 'save-data', 'few-cores', 'small-texture', 'software-gpu', 'slow-frames', 'link', 'user'];
    for (const lang of ['ro', 'en'] as const) for (const r of reasons) {
      const html = renderToStaticMarkup(createElement(LiteNotice, { device: device(r), lang, href: 'https://x.org/', userAgent: CHROME, onMode: noop }));
      expect(html.length, `${lang} ${r}`).toBeGreaterThan(80);
      expect(html, `${lang} ${r}`).not.toContain('undefined');
    }
  });
});

describe('the texts of the light mode', () => {
  it('no em or en dash, no hyphen between sentences', () => {
    for (const f of ['ui/ModeSwitch.tsx', 'ui/LiteNotice.tsx', 'core/lite-mode.ts', 'core/lite-fx.ts', 'core/lite-camera.ts', 'map/lite-map.ts', 'map/use-lite.ts']) {
      const text = readFileSync(join(__dirname, '..', f), 'utf8');
      expect(/[\u2013\u2014]/.test(text), f).toBe(false);
      expect(/'[^'\n]* - [^'\n]*'/.test(text), f).toBe(false);
    }
  });
});

describe("the link's mode=2d|3d beside the story's own mode", () => {
  const defaults = { place: 'cluj-napoca', theme: 'civic', modules: [] };
  it('the story mode is read whichever comes first', () => {
    expect(readState('?place=cluj-napoca&mode=2d&mode=scroll', defaults as never).mode).toBe('scroll');
    expect(readState('?place=cluj-napoca&mode=slides&mode=3d', defaults as never).mode).toBe('slides');
    expect(readState('?place=cluj-napoca&mode=2d', defaults as never).mode).toBeUndefined();
  });
  it('writeState without a window keeps only the story mode', () => {
    expect(writeState({ ...defaults, mode: 'scroll' } as never)).toContain('mode=scroll');
  });
});
